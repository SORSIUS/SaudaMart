from uuid import UUID

from pydantic import BaseModel, Field


class AskRequest(BaseModel):
    scheme_id: UUID
    question: str = Field(min_length=1, max_length=500, pattern=r"\S")
    review_latest: bool = False
