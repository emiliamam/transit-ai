from typing import Any

from fastapi import Query
from pydantic import BaseModel


class ErrorBody(BaseModel):
    code: str
    message: str
    details: dict[str, Any] = {}


class ErrorResponse(BaseModel):
    """Формат любой ошибки API (api-contract §0)."""

    error: ErrorBody


class Page[T](BaseModel):
    """Формат списков: {"items": [...], "total": N}."""

    items: list[T]
    total: int


class Pagination:
    """Зависимость FastAPI: параметры limit/offset с ограничениями из контракта."""

    def __init__(
        self,
        limit: int = Query(50, ge=1, le=200, description="Сколько элементов вернуть"),
        offset: int = Query(0, ge=0, description="Сколько элементов пропустить"),
    ) -> None:
        self.limit = limit
        self.offset = offset


# Общие описания ошибок для OpenAPI, чтобы frontend видел формат в /docs
ERROR_RESPONSES: dict[int | str, dict[str, Any]] = {
    422: {"model": ErrorResponse, "description": "Ошибка валидации"},
    500: {"model": ErrorResponse, "description": "Внутренняя ошибка"},
}
