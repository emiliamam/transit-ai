from pydantic import BaseModel


class MockStatus(BaseModel):
    llm: bool
    ml: bool


class LlmStatus(BaseModel):
    primary: bool
    fallback: bool


class KbStatus(BaseModel):
    documents: int
    chunks: int


class HealthResponse(BaseModel):
    status: str
    version: str
    mock: MockStatus
    models: dict[str, str]
    llm: LlmStatus
    kb: KbStatus
