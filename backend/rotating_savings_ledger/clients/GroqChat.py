import httpx


class GroqChat:
    def __init__(self, http: httpx.AsyncClient, key: str, model: str):
        self.http = http
        self.key = key
        self.model = model

    async def complete(self, messages: list[dict], tools: list[dict] | None = None) -> dict:
        payload = {
            "model": self.model,
            "messages": messages,
            "max_completion_tokens": 600,
        }
        if tools:
            payload.update(tools=tools, tool_choice="required", parallel_tool_calls=False)
        response = await self.http.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": f"Bearer {self.key}"},
            json=payload,
        )
        response.raise_for_status()
        message = response.json()["choices"][0]["message"]
        if not isinstance(message, dict):
            raise ValueError("Provider did not return a message object")
        return message
