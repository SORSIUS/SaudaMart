import os
from dataclasses import dataclass, field
from pathlib import Path

from .GuideIndex import DEFAULT_CACHE, DEFAULT_INDEX


@dataclass(frozen=True)
class Settings:
    supabase_url: str = field(default_factory=lambda: os.getenv("SUPABASE_URL", ""))
    supabase_key: str = field(default_factory=lambda: os.getenv("SUPABASE_PUBLISHABLE_KEY", ""))
    groq_key: str = field(default_factory=lambda: os.getenv("GROQ_API_KEY", ""))
    model: str = field(default_factory=lambda: os.getenv("GROQ_MODEL", "openai/gpt-oss-120b"))
    origins: str = field(default_factory=lambda: os.getenv("WEB_ORIGINS", "http://localhost:5173"))
    guide_index: Path = field(default_factory=lambda: Path(os.getenv("LEDGER_GUIDE_INDEX") or DEFAULT_INDEX))
    model_cache: Path = field(default_factory=lambda: Path(os.getenv("LEDGER_MODEL_CACHE") or DEFAULT_CACHE))
