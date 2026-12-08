"""Единый формат ошибок API: {"error": {"code", "message", "details"}} (api-contract §0)."""

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger(__name__)

# HTTP-статус → (code, сообщение по умолчанию)
_STATUS_CODES: dict[int, tuple[str, str]] = {
    400: ("bad_request", "Неверный запрос"),
    401: ("unauthorized", "Требуется авторизация"),
    403: ("forbidden", "Недостаточно прав"),
    404: ("not_found", "Ресурс не найден"),
    405: ("bad_request", "Метод не поддерживается"),
    409: ("conflict", "Конфликт данных"),
    413: ("file_too_large", "Файл слишком большой"),
    415: ("unsupported_file_type", "Неподдерживаемый тип файла"),
    422: ("validation_error", "Ошибка валидации запроса"),
    502: ("llm_unavailable", "LLM недоступна"),
}


class ApiError(Exception):
    """Бросается из кода приложения; превращается в JSON-ответ с нужным статусом."""

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        details: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details = details or {}


def error_response(
    status_code: int, code: str, message: str, details: dict[str, Any] | None = None
) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"error": {"code": code, "message": message, "details": details or {}}},
    )


async def _api_error_handler(_: Request, exc: ApiError) -> JSONResponse:
    return error_response(exc.status_code, exc.code, exc.message, exc.details)


async def _http_error_handler(_: Request, exc: StarletteHTTPException) -> JSONResponse:
    # Сюда попадают ошибки самого Starlette (404 маршрута, 405 и т.п.) с английским detail.
    # Код приложения бросает ApiError, поэтому здесь всегда отдаём русский текст по умолчанию.
    code, message = _STATUS_CODES.get(exc.status_code, ("error", "Ошибка"))
    return error_response(exc.status_code, code, message)


async def _validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    fields = [
        {
            "loc": ".".join(str(p) for p in err["loc"]),
            "message": err["msg"],
            "type": err["type"],
        }
        for err in exc.errors()
    ]
    return error_response(422, "validation_error", "Ошибка валидации запроса", {"fields": fields})


async def _unhandled_error_handler(_: Request, exc: Exception) -> JSONResponse:
    logger.exception("Необработанная ошибка: %s", exc)
    return error_response(500, "internal_error", "Внутренняя ошибка сервера")


def register_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(ApiError, _api_error_handler)
    app.add_exception_handler(StarletteHTTPException, _http_error_handler)
    app.add_exception_handler(RequestValidationError, _validation_error_handler)
    app.add_exception_handler(Exception, _unhandled_error_handler)
