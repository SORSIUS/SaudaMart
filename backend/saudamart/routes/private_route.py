from fastapi import HTTPException, Request, Response
from fastapi.exceptions import ResponseValidationError
from fastapi.routing import APIRoute


class MarketplaceRoute(APIRoute):
    def get_route_handler(self):
        handle = super().get_route_handler()

        async def route(request: Request) -> Response:
            try:
                response = await handle(request)
            except ResponseValidationError as error:
                raise HTTPException(502, "Marketplace data is temporarily unavailable.") from error
            if request.method == "GET":
                response.headers["Cache-Control"] = "no-store"
            return response

        return route
