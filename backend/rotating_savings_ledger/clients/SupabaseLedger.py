import httpx
from fastapi import HTTPException


class SupabaseLedger:
    def __init__(self, http: httpx.AsyncClient, base_url: str, key: str):
        self.http = http
        self.base_url = base_url.rstrip("/")
        self.key = key

    async def read_summary(self, token: str, scheme_id: str) -> dict:
        headers = {"apikey": self.key, "Authorization": f"Bearer {token}"}
        result = await self.http.post(
            f"{self.base_url}/rest/v1/rpc/agent_ledger_summary",
            headers=headers,
            json={"p_scheme": scheme_id},
        )
        if result.status_code == 401:
            raise HTTPException(401, "Sign in again to ask Rotating-Savings-Ledger.")
        if result.status_code == 403:
            raise HTTPException(404, "Scheme is unavailable.")
        result.raise_for_status()
        summary = result.json() if result.content else None
        if not summary:
            raise HTTPException(404, "Scheme is unavailable.")
        return summary
