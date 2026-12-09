import json
import math
from functools import lru_cache

import httpx
from starlette.concurrency import run_in_threadpool

MODEL = "BAAI/bge-small-en-v1.5"


@lru_cache(maxsize=1)
def embedding_model():
    from fastembed import TextEmbedding

    return TextEmbedding(model_name=MODEL, threads=2)


def _embed(texts, query):
    model = embedding_model()
    vectors = model.query_embed(texts) if query else model.passage_embed(texts)
    values = [vector.tolist() for vector in vectors]
    if len(values) != len(texts) or any(len(v) != 384 or not all(map(math.isfinite, v)) for v in values):
        raise ValueError("Embedding provider returned invalid data.")
    # Cosine similarity is scale invariant. Compact fixed-point values preserve
    # six decimal places without sending long decimal strings to PostgREST.
    return [json.dumps([round(value * 1000000) for value in v], separators=(",", ":")) for v in values]


async def embed(texts: list[str], *, query: bool = False) -> list[str]:
    return await run_in_threadpool(_embed, texts, query)


class GroqTools:
    def __init__(self, http: httpx.AsyncClient, key: str, model: str):
        self.http = http
        self.key = key
        self.model = model
        self.usage = {"input_tokens": 0, "output_tokens": 0}

    async def next_call(self, messages, tools):
        request = httpx.Request(
            "POST", "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": "Bearer " + self.key},
            json={"model": self.model, "messages": messages, "tools": tools, "tool_choice": "required",
                  "parallel_tool_calls": False, "temperature": 0, "max_completion_tokens": 1024},
        )
        response = await self.http.send(request)
        response.raise_for_status()
        result = response.json()
        usage = result.get("usage", {})
        if isinstance(usage, dict):
            for field, provider_name in (("input_tokens", "prompt_tokens"), ("output_tokens", "completion_tokens")):
                tokens = usage.get(provider_name)
                if type(tokens) is int and 0 <= tokens <= 1000000:
                    self.usage[field] += tokens
        message = result["choices"][0]["message"]
        calls = message.get("tool_calls") or []
        if len(calls) != 1:
            raise ValueError("Expected one tool call.")
        call = calls[0]
        function = call["function"]
        if call["type"] != "function" or not call["id"] or json.loads(function["arguments"]) != {}:
            raise ValueError("Invalid tool call.")
        return call
