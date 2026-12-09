from starlette.datastructures import Headers, MutableHeaders
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

MAX_MARKETPLACE_BODY = 32 * 1024


class RequestSecurityMiddleware:
    """Bound JSON before framework parsing and protect private responses from caching."""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path = scope["path"]
        marketplace = path == "/v1/marketplace" or path.startswith("/v1/marketplace/")

        async def secure_send(message: Message):
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["X-Content-Type-Options"] = "nosniff"
                headers["X-Frame-Options"] = "DENY"
                headers["Referrer-Policy"] = "no-referrer"
                if marketplace or path.startswith("/v1/auth/"):
                    headers["Cache-Control"] = "no-store"
            await send(message)

        if not marketplace or scope["method"] not in {"POST", "PUT", "PATCH"}:
            await self.app(scope, receive, secure_send)
            return

        limit = 768 * 1024 if scope["method"] == "POST" and path.endswith("/research/sheets") else MAX_MARKETPLACE_BODY
        length = Headers(scope=scope).get("content-length")
        if length is not None:
            if not length.isascii() or not length.isdecimal() or len(length) > 20:
                await JSONResponse({"detail": "Invalid request size."}, status_code=400)(scope, receive, secure_send)
                return
            if int(length) > limit:
                await self.reject(scope, receive, secure_send)
                return

        body = bytearray()
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            chunk = message.get("body", b"")
            if len(body) + len(chunk) > limit:
                await self.reject(scope, receive, secure_send)
                return
            body.extend(chunk)
            if not message.get("more_body", False):
                break

        pending = True

        async def bounded_receive() -> Message:
            nonlocal pending
            if pending:
                pending = False
                return {"type": "http.request", "body": bytes(body), "more_body": False}
            return await receive()

        await self.app(scope, bounded_receive, secure_send)

    @staticmethod
    async def reject(scope: Scope, receive: Receive, send: Send):
        await JSONResponse({"detail": "Marketplace request is too large."}, status_code=413)(scope, receive, send)
