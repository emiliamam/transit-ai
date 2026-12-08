# Python 3.12 — как в Colab, где сохранялись артефакты моделей (scikit-learn 1.6.1, numpy 2.x)
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Сначала зависимости — чтобы слой кешировался, пока не меняется pyproject.toml
COPY pyproject.toml ./
RUN mkdir app && touch app/__init__.py && pip install ".[dev]" && rm -rf app

COPY app ./app
COPY tests ./tests

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
