import os
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Settings:
    supabase_url: str = field(default_factory=lambda: os.getenv("SUPABASE_URL", ""))
    supabase_key: str = field(default_factory=lambda: os.getenv("SUPABASE_PUBLISHABLE_KEY", ""))
    origins: str = field(default_factory=lambda: os.getenv("WEB_ORIGINS", "http://localhost:5173"))
    send_email_hook_secret: str = field(
        default_factory=lambda: os.getenv("SUPABASE_SEND_EMAIL_HOOK_SECRET", ""), repr=False
    )
    smtp_host: str = field(default_factory=lambda: os.getenv("SMTP_HOST", ""))
    smtp_port: str = field(default_factory=lambda: os.getenv("SMTP_PORT", "587"))
    smtp_username: str = field(default_factory=lambda: os.getenv("SMTP_USERNAME", ""))
    smtp_password: str = field(default_factory=lambda: os.getenv("SMTP_PASSWORD", ""), repr=False)
    smtp_from_email: str = field(default_factory=lambda: os.getenv("SMTP_FROM_EMAIL", ""))
