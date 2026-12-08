import logging

from fastapi import APIRouter, FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from app import __version__
from app.api import health
from app.config import Settings, get_settings
from app.errors import register_error_handlers
from app.schemas.common import ERROR_RESPONSES

API_PREFIX = "/api/v1"


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    logging.basicConfig(
        level=settings.log_level.upper(),
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )

    app = FastAPI(
        title="TransitAI API",
        version=__version__,
        description="Backend ассистента диспетчера. Контракт: docs/api-contract.md",
        responses=ERROR_RESPONSES,
    )
    app.dependency_overrides[get_settings] = lambda: settings

    register_error_handlers(app)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Mock", "Content-Disposition"],
    )

    if settings.mock_enabled:

        @app.middleware("http")
        async def mark_mock(request: Request, call_next) -> Response:
            response = await call_next(request)
            response.headers["X-Mock"] = "true"
            return response

    api = APIRouter(prefix=API_PREFIX)
    api.include_router(health.router)
    app.include_router(api)

    logging.getLogger(__name__).info(
        "TransitAI backend %s запущен: env=%s, mock_llm=%s, mock_ml=%s",
        __version__,
        settings.app_env,
        settings.mock_llm,
        settings.mock_ml,
    )
    return app


app = create_app()
