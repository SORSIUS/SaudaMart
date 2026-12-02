import re
from email.errors import MessageError
from email.headerregistry import Address
from email.message import EmailMessage
from typing import Literal
from urllib.parse import urlencode, urlsplit

from fastapi import Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from standardwebhooks.webhooks import EmptyWebhookSecretError, Webhook, WebhookVerificationError
from starlette.concurrency import run_in_threadpool

from ..clients.SmtpMailer import SmtpMailer


class AuthUser(BaseModel):
    email: str


class AuthEmailData(BaseModel):
    email_action_type: Literal["signup", "recovery"]
    token: str = ""
    token_hash: str = ""
    site_url: str = ""


class AuthEmailEvent(BaseModel):
    user: AuthUser
    email_data: AuthEmailData


def _hook_error(status: int, message: str) -> JSONResponse:
    return JSONResponse({"error": {"http_code": status, "message": message}}, status_code=status)


def _auth_email(event: AuthEmailEvent, sender: Address, supabase_url: str) -> EmailMessage:
    message = EmailMessage()
    message["From"] = sender
    recipient = Address(addr_spec=event.user.email)
    if not recipient.username or not recipient.domain:
        raise ValueError("Invalid recipient")
    message["To"] = recipient
    data = event.email_data
    if data.email_action_type == "signup":
        site = urlsplit(data.site_url)
        if not data.token_hash or site.scheme not in {"http", "https"} or not site.hostname or site.username is not None:
            raise ValueError("Missing or invalid signup details")
        query = urlencode({"token": data.token_hash, "type": "signup", "redirect_to": data.site_url})
        verify_url = f"{supabase_url.rstrip('/')}/auth/v1/verify?{query}"
        message["Subject"] = "Confirm your Rotating Savings Ledger account"
        message.set_content(f"Open this link to confirm your email address:\n\n{verify_url}\n")
    else:
        if not re.fullmatch(r"[0-9]{6,10}", data.token):
            raise ValueError("Invalid recovery code")
        message["Subject"] = "Your Rotating Savings Ledger recovery code"
        message.set_content(
            f"Enter this code on the password recovery screen:\n\n{data.token}\n\n"
            "If you did not request a password reset, you can ignore this email.\n"
        )
    return message


async def send_auth_email(request: Request):
    settings = request.app.state.settings
    if not all((
        settings.send_email_hook_secret, settings.supabase_url, settings.smtp_host,
        settings.smtp_username, settings.smtp_password, settings.smtp_from_email,
    )):
        return _hook_error(503, "Account email is unavailable.")

    try:
        verifier = Webhook(settings.send_email_hook_secret.removeprefix("v1,"))
        port = int(settings.smtp_port)
        if not 1 <= port <= 65535:
            raise ValueError("Invalid SMTP port")
        sender = Address("Rotating Savings Ledger", addr_spec=settings.smtp_from_email)
        if not sender.username or not sender.domain:
            raise ValueError("Invalid sender")
    except (EmptyWebhookSecretError, MessageError, ValueError):
        return _hook_error(503, "Account email is unavailable.")

    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > 64 * 1024:
            return _hook_error(413, "Email hook payload is too large.")
        body.extend(chunk)

    try:
        payload = verifier.verify(bytes(body), dict(request.headers))
    except (WebhookVerificationError, ValueError):
        return _hook_error(401, "Invalid email hook signature.")

    try:
        event = AuthEmailEvent.model_validate(payload)
        message = _auth_email(event, sender, settings.supabase_url)
    except (MessageError, ValueError):
        return _hook_error(400, "Invalid or unsupported account email.")

    try:
        await run_in_threadpool(SmtpMailer(settings, port).send, message)
    except OSError:
        return _hook_error(503, "Account email could not be delivered.")
    return {}
