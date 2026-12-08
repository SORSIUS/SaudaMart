import json
import secrets
import smtplib
from base64 import b64encode
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, urlsplit
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient
from standardwebhooks.webhooks import Webhook

from saudamart.clients.SmtpMailer import SmtpMailer
from saudamart.create_app import create_app
from saudamart.Settings import Settings


SECRET = "whsec_" + b64encode(secrets.token_bytes(32)).decode("ascii")
PATH = "/v1/auth/email-hook"


@pytest.fixture
def settings():
    return Settings(
        supabase_url="https://ledger.supabase.co",
        send_email_hook_secret=f"v1,{SECRET}",
        smtp_host="smtp.example.com",
        smtp_username="test-user",
        smtp_password="test-smtp-password",
        smtp_from_email="sender@example.com",
    )


@pytest.fixture
def hook(settings, monkeypatch):
    send = Mock()
    monkeypatch.setattr(SmtpMailer, "send", send)
    return TestClient(create_app(settings)), send


def signed_email(action, *, sent_at=None):
    body = json.dumps({
        "user": {"email": "member@example.com"},
        "email_data": {
            "email_action_type": action,
            "token": "01234567",
            "token_hash": "signup-token-hash",
            "site_url": "https://ledger.example.com",
            "redirect_to": "https://untrusted.example.com",
        },
    })
    now = sent_at or datetime.now(timezone.utc)
    return body, {
        "webhook-id": "test-account-email",
        "webhook-timestamp": str(int(now.timestamp())),
        "webhook-signature": Webhook(SECRET).sign("test-account-email", now, body),
    }


def test_signup_sends_verification_link(hook):
    client, send = hook
    body, headers = signed_email("signup")

    response = client.post(PATH, content=body, headers=headers)

    assert response.status_code == 200, response.text
    assert response.json() == {}
    send.assert_called_once()
    message = send.call_args.args[0]
    assert message["From"].addresses[0].addr_spec == "sender@example.com"
    assert message["To"].addresses[0].addr_spec == "member@example.com"
    link = urlsplit(message.get_content().splitlines()[2])
    assert (link.scheme, link.netloc, link.path) == ("https", "ledger.supabase.co", "/auth/v1/verify")
    assert parse_qs(link.query) == {
        "token": ["signup-token-hash"],
        "type": ["signup"],
        "redirect_to": ["https://ledger.example.com"],
    }


def test_recovery_sends_code_with_leading_zero(hook):
    client, send = hook
    body, headers = signed_email("recovery")

    assert client.post(PATH, content=body, headers=headers).status_code == 200

    send.assert_called_once()
    assert send.call_args.args[0].get_content().splitlines()[2] == "01234567"


def test_unsigned_tampered_and_malformed_requests_do_not_send(hook):
    client, send = hook
    body, headers = signed_email("signup")

    assert client.post(PATH, content=body).status_code == 401
    assert client.post(PATH, content=body + " ", headers=headers).status_code == 401
    malformed = {**headers, "webhook-signature": "invalid"}
    assert client.post(PATH, content=body, headers=malformed).status_code == 401
    send.assert_not_called()


def test_expired_email_signature_does_not_send(hook):
    client, send = hook
    body, headers = signed_email("recovery", sent_at=datetime.now(timezone.utc) - timedelta(minutes=10))
    assert client.post(PATH, content=body, headers=headers).status_code == 401
    send.assert_not_called()


def test_unsupported_email_action_does_not_send(hook):
    client, send = hook
    body, headers = signed_email("magiclink")

    assert client.post(PATH, content=body, headers=headers).status_code == 400
    send.assert_not_called()


def test_smtp_failure_returns_generic_error(hook):
    client, send = hook
    send.side_effect = smtplib.SMTPAuthenticationError(535, b"private provider diagnostic")
    body, headers = signed_email("recovery")

    response = client.post(PATH, content=body, headers=headers)

    assert response.status_code == 503
    assert response.json() == {"error": {"http_code": 503, "message": "Account email could not be delivered."}}


@pytest.mark.parametrize(("port", "connector"), [(587, "SMTP"), (465, "SMTP_SSL")])
def test_mailer_uses_tls_and_authenticates_before_sending(settings, monkeypatch, port, connector):
    connect = Mock()
    monkeypatch.setattr(smtplib, connector, connect)
    message = Mock()

    SmtpMailer(settings, port).send(message)

    connection = connect.return_value
    assert connect.call_args.args == ("smtp.example.com", port)
    expected = ["login", "send_message", "close"]
    if port == 587:
        expected.insert(0, "starttls")
        assert connection.starttls.call_args.kwargs["context"].check_hostname
    else:
        assert connect.call_args.kwargs["context"].check_hostname
    assert [call[0] for call in connection.method_calls] == expected
    connection.login.assert_called_once_with("test-user", "test-smtp-password")
    connection.send_message.assert_called_once_with(message)
