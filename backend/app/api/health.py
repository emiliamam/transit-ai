from fastapi import APIRouter, Depends

from app import __version__
from app.config import Settings, get_settings
from app.schemas.health import HealthResponse, KbStatus, LlmStatus, MockStatus

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse, summary="Состояние сервиса")
def health(settings: Settings = Depends(get_settings)) -> HealthResponse:
    # TODO(B5): статусы моделей из ModelRegistry
    # TODO(B7): реальная проверка доступности LLM (сейчас — «настроена ли»)
    # TODO(B8): число документов и фрагментов в базе знаний
    return HealthResponse(
        status="ok",
        version=__version__,
        mock=MockStatus(llm=settings.mock_llm, ml=settings.mock_ml),
        models={},
        llm=LlmStatus(
            primary=settings.mock_llm
            or bool(settings.llm_primary_base_url and settings.llm_primary_model),
            fallback=settings.mock_llm
            or bool(settings.llm_fallback_base_url and settings.llm_fallback_model),
        ),
        kb=KbStatus(documents=0, chunks=0),
    )
