# TransitAI — архитектура backend

Версия: 0.2 (черновик, 2026-12-08).

## Компоненты

```
frontend (SPA) ──HTTP JSON──▶ backend (FastAPI, Python 3.11)
                                │
                                ├─ LLM-клиент ──▶ основная LLM  (OpenAI-совместимый API)
                                │               └▶ запасная LLM (OpenAI-совместимый API)
                                ├─ Оркестратор (LangChain): router → агенты → final
                                │    ├─ knowledge_agent → RAG (Chroma + e5-small)
                                │    ├─ ml_agent        → models/* (Predictor)
                                │    └─ data_agent      → таблицы (pandas) + Open-Meteo (погода, интернет)
                                ├─ SQLite (пользователи, чаты, инциденты, логи, оценки)
                                └─ /data (файлы, индекс Chroma)
```

## LLM

- Используется один клиент с OpenAI-совместимым API (`langchain-openai` → `ChatOpenAI(base_url=...)`). Провайдеры и модели задаются только в `.env`, код о вендоре ничего не знает.
- **Правило fallback.** Основная LLM получает 1 повтор. Если после него всё равно таймаут, ошибка 5xx, 429 или нет соединения — запрос уходит в запасную. На ошибки 4xx (кроме 429) fallback не срабатывает, потому что это ошибка в нашем запросе.
- **Требование к провайдеру:** поддержка `tools` (function calling) в Chat Completions.

## Эмбеддинги и RAG

- Модель `intfloat/multilingual-e5-small`: 384 измерения, понимает русский, работает на CPU внутри backend. Скачивается при сборке Docker-образа.
- Хранилище — Chroma, файлы лежат в `/data/chroma`.
- Разбиение текста: фрагменты по 800 символов с перекрытием 150, по запросу берутся `top_k = 4` лучших.
- Загрузка документов: PDF через `pypdf`, DOCX через `python-docx`, TXT как есть.
- Начальный набор документов из `kb/` загружается при первом старте.

## Цепочки LangChain (≥3) и контекстные окна (≥2)

| Цепочка | Что делает |
|---|---|
| `router_chain` | По запросу пользователя и контексту решает, какие агенты и инструменты нужны. Ответ — структурированный JSON |
| `extract_chain` | Извлекает `IncidentFeatures` из текста (structured output) |
| `rag_chain` | Переформулирует запрос, ищет в Chroma и отдаёт фрагменты |
| `ml_interpret_chain` | Объясняет результат модели простым языком, с учётом её ограничений |
| `final_chain` | Собирает итоговый ответ диспетчеру из ML, RAG и данных, со ссылками на источники |

Контекстные окна:
1. **Контекст диалога** — последние N сообщений чата и краткое резюме более старых.
2. **Контекст инцидента** — структурированные результаты анализа (`features`, `ml_results`, `sources`). Привязан к чату с `mode = incident` и подставляется в каждый запрос этого чата.

## Агенты (≥3)

| Агент | Инструменты |
|---|---|
| `knowledge_agent` | `kb_search` |
| `ml_agent` | `accident_severity`, `message_classification`, `car_damage`, `dispatch_recommendation` |
| `data_agent` | `table_query` (pandas по загруженному CSV/XLSX), `weather_now` (Open-Meteo, без ключа), `accident_stats` (агрегаты по `points.csv`) |

Кроме агента, Open-Meteo используется ещё в одном месте: в «Анализе инцидента» он дополняет недостающие погодные признаки модели 01, если известны координаты (`enrich_weather`).

Типовой сценарий, где ML и RAG работают вместе:
1. `ml_agent` получает Severity и рекомендации.
2. `knowledge_agent` ищет регламент для такого типа инцидента.
3. `final_chain` формирует рекомендацию диспетчеру.

## Логирование и оценка качества

- Каждый запрос к `/chats/*/messages` и `/incidents/analyze` записывается в таблицу `request_logs`: пользователь, запрос, провайдер LLM, инструменты, время ответа, ошибка.
- Пользователь может оценить ответ 👍/👎.
- Демонстрационные сценарии лежат в `backend/eval/scenarios.yaml`: вопрос, ожидаемые инструменты, ключевые слова в ответе. Их запускает `POST /admin/eval/run`, результаты идут в отчёт.

## Docker Compose

| Сервис | Порт | Описание |
|---|---|---|
| `backend` | 8000 | FastAPI; volume `./data:/data`; `./models` монтируется только для чтения |
| `frontend` | 3000 | SPA; проксирует `/api` на `backend:8000` |

### `.env` (пример — в `.env.example`)

```
LLM_PRIMARY_BASE_URL=   LLM_PRIMARY_API_KEY=   LLM_PRIMARY_MODEL=
LLM_FALLBACK_BASE_URL=  LLM_FALLBACK_API_KEY=  LLM_FALLBACK_MODEL=
LLM_TIMEOUT_S=30
EMBEDDING_MODEL=intfloat/multilingual-e5-small
JWT_SECRET=  JWT_TTL_HOURS=24
ADMIN_USERNAME=admin  ADMIN_PASSWORD=
MOCK_LLM=false  MOCK_ML=false
APP_ENV=development        # production + включённый MOCK_* → backend не стартует
```

## Структура репозитория

```
backend/      FastAPI-приложение
frontend/     SPA
models/       артефакты и predictor.py моделей (ML)
notebooks/    обучение (ML)
kb/           исходные документы базы знаний
docs/         контракты
docker-compose.yml, .env.example
```
