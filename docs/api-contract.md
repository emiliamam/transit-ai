# TransitAI — API-контракт (backend ↔ frontend)

Версия: 0.2 (черновик, 2026-12-08). Источник истины для frontend. Любое изменение — через PR в этот файл.

Изменения в 0.2: поле `feature_sources` вместо `extracted_fields`; обогащение погодой (`enrich_weather`); правила валидации `IncidentFeatures`; инциденты неизменяемы, повторный анализ создаёт новую версию (`parent_incident_id`); метка `mock` у результатов.

## 0. Общие правила

| Что | Правило |
|---|---|
| Базовый URL | `/api/v1` (в docker compose frontend проксирует `/api` на backend) |
| Формат | JSON, UTF-8. Загрузка файлов — `multipart/form-data` |
| Авторизация | `Authorization: Bearer <access_token>` во всех запросах, кроме `/auth/register`, `/auth/login`, `/health` |
| ID | строки UUID |
| Даты | ISO 8601 в UTC: `2026-12-06T15:30:00Z` |
| Списки | `{"items": [...], "total": 42}`, параметры `limit` (по умолчанию 50, максимум 200) и `offset` |
| Язык | тексты для пользователя — на русском |
| Таймауты | `POST /chats/{id}/messages` и `POST /incidents/analyze` могут идти до 60 с (несколько вызовов LLM). Frontend ставит таймаут 120 с и показывает индикатор загрузки |

### Формат ошибки (всегда один)

```json
{
  "error": {
    "code": "validation_error",
    "message": "Поле description или features обязательно",
    "details": {}
  }
}
```

| HTTP | `code` | Когда |
|---|---|---|
| 400 | `bad_request` | Неверный запрос |
| 401 | `unauthorized` | Нет токена, он неверный или истёк |
| 403 | `forbidden` | Не хватает роли |
| 404 | `not_found` | Объект не найден или принадлежит другому пользователю |
| 409 | `conflict` | Например, логин уже занят |
| 413 | `file_too_large` | Превышен размер файла |
| 415 | `unsupported_file_type` | Неподдерживаемый тип файла |
| 422 | `validation_error` | Ошибка валидации полей: `details.fields = [{"loc": "body.username", "message": "...", "type": "string_too_short"}]` |
| 502 | `llm_unavailable` | Не ответили ни основная, ни запасная LLM |
| 500 | `internal_error` | Прочие ошибки |

Ошибка одной ML-модели **не** даёт ошибку HTTP: запрос возвращает 200, а у этой модели `status: "error"` (см. `ModelResult`).

---

## 1. Авторизация

Роли: `dispatcher` (по умолчанию) и `admin`. Администратор может всё, что может диспетчер, плюс управлять базой знаний, смотреть логи и запускать оценку качества. Первый администратор создаётся из `.env` при старте backend. Токен JWT живёт 24 часа, refresh-токена нет: когда токен истёк, пользователь входит заново.

### `POST /auth/register`
```json
// запрос
{ "username": "ivanov", "password": "secret123", "full_name": "Иванов И.И." }
// ответ 201 — User
```
Требования: `username` — 3–32 символа `[a-zA-Z0-9_]`; `password` — не короче 6 символов; `full_name` — необязательно. Если логин занят, ответ 409.

### `POST /auth/login`
```json
// запрос
{ "username": "ivanov", "password": "secret123" }
// ответ 200
{ "access_token": "eyJ...", "token_type": "bearer", "expires_in": 86400, "user": { /* User */ } }
```
Неверный логин или пароль — 401.

### `GET /auth/me` → `User`

```json
// User
{ "id": "uuid", "username": "ivanov", "full_name": "Иванов И.И.", "role": "dispatcher", "created_at": "..." }
```

---

## 2. Чаты (сессии диалога)

Каждый пользователь видит только свои чаты.

`mode` у чата — одно из двух значений:
- `chat` — свободный диалог;
- `incident` — чат, созданный из «Анализа инцидента». Его можно продолжать вопросами, ассистент помнит результаты анализа.

| Метод | Путь | Тело / параметры | Ответ |
|---|---|---|---|
| GET | `/chats` | `limit`, `offset` | `{items: Chat[], total}`, сортировка по `updated_at` (новые сверху) |
| POST | `/chats` | `{ "title": "необязательно" }` | `201 Chat` (`mode: "chat"`) |
| GET | `/chats/{chat_id}` | — | `ChatDetail` |
| PATCH | `/chats/{chat_id}` | `{ "title": "..." }` | `Chat` |
| DELETE | `/chats/{chat_id}` | — | `204` |
| DELETE | `/chats/{chat_id}/messages` | — | `204` — очищает историю, сам чат остаётся |
| GET | `/chats/{chat_id}/export` | — | `200 text/markdown`, файл `chat-<id>.md` (кнопка «Сохранить диалог») |
| POST | `/chats/{chat_id}/messages` | `SendMessageRequest` | `SendMessageResponse` |
| POST | `/messages/{message_id}/feedback` | `{ "rating": 1 }` или `{ "rating": -1 }` | `204` — оценка ответа (👍/👎) |

Если у нового чата нет `title`, backend сам ставит название по первому сообщению (первые 50 символов).

```json
// Chat
{ "id": "uuid", "title": "ДТП на I-95", "mode": "chat", "incident_id": null,
  "created_at": "...", "updated_at": "...", "message_count": 4 }

// ChatDetail = Chat + messages (по возрастанию created_at)
{ "...поля Chat...": "...", "messages": [ /* Message */ ] }
```

### Отправка сообщения

```json
// SendMessageRequest
{
  "content": "Сильный ливень, на перекрёстке столкнулись две машины, есть пострадавший. Что делать?",
  "attachments": ["file-uuid"],   // необязательно: id из POST /files (purpose image или table)
  "llm": "auto"                   // необязательно: auto | primary | fallback
}

// SendMessageResponse
{ "user_message": { /* Message */ }, "assistant_message": { /* Message */ } }
```

`content` — от 1 до 4000 символов. Как используются вложения:
- `image` — по каждому изображению запускается модель `car_damage`;
- `table` — агент данных может отвечать на вопросы по таблице.

### Message

```json
{
  "id": "uuid",
  "role": "assistant",                  // user | assistant
  "content": "### Оценка ситуации\n...", // Markdown
  "attachments": [ /* FileRef */ ],
  "created_at": "...",

  // поля ниже заполнены только у assistant (у user — пустые или null)
  "ml_results": [ /* ModelResult */ ],
  "sources":    [ /* Source */ ],
  "trace":      [ /* TraceStep */ ],
  "llm": { "provider": "primary", "model": "deepseek-chat", "latency_ms": 2310 },
  "feedback": null                      // 1 | -1 | null
}
```

`TraceStep` — шаги, которые выполнил ассистент. Frontend может показать их в раскрывающемся блоке «Как получен ответ»:
```json
{ "agent": "ml_agent", "tool": "accident_severity", "status": "ok", "duration_ms": 35, "summary": "Severity = 3" }
```
Возможные значения `agent`: `router`, `knowledge_agent`, `ml_agent`, `data_agent`, `final`.

---

## 3. Анализ инцидента

Используется в режиме «Анализ инцидента» (форма). Модели запускаются **только при наличии нужных входных данных**:

| Модель | Когда запускается |
|---|---|
| `message_classification` | есть `description` |
| `accident_severity` | есть хотя бы 3 известных признака в `features` (после того как LLM дополнила их из `description`) |
| `car_damage` | есть `image_file_ids`; модель запускается по каждому фото |
| `dispatch_recommendation` | отработала хотя бы одна из моделей выше |

Остальные модели получают `status: "skipped"` и причину.

### `POST /incidents/analyze`

```json
// AnalyzeIncidentRequest — нужно хотя бы одно из трёх: description, features, image_file_ids
{
  "description": "Ночью на трассе фура столкнулась с легковушкой, гололёд, есть пострадавшие",
  "features": { /* IncidentFeatures, все поля необязательные */ },
  "image_file_ids": ["file-uuid"],
  "extract_features": true,   // LLM дополняет features из description
  "enrich_weather": true,     // если есть координаты, недостающая погода берётся из Open-Meteo
  "parent_incident_id": null, // повторный анализ: id предыдущей версии инцидента
  "llm": "auto"
}
```

Каждое поле `features` берётся из первого источника, где оно есть, в таком порядке приоритета: **форма → текст (LLM) → вычисление или внешний источник → пусто**. Backend никогда не придумывает значения: если поле никто не заполнил, оно остаётся `null`.

```json
// AnalyzeIncidentResponse
{
  "incident_id": "uuid",
  "version": 1,                      // 1 — первый анализ, 2, 3… — повторные (по parent_incident_id)
  "parent_incident_id": null,
  "chat_id": "uuid",                 // созданный чат с mode=incident; по нему можно задавать уточняющие вопросы
  "features": { /* IncidentFeatures — итоговые значения */ },
  "feature_sources": {               // откуда взялось каждое непустое поле (для подсветки в UI)
    "occurred_at": "form",           // form | text | computed | external
    "weather": "text",
    "temperature_c": "external",
    "is_daylight": "computed"
  },
  "results": {
    "message_classification": { /* ModelResult */ },
    "accident_severity":      { /* ModelResult */ },
    "car_damage":             [ /* ModelResult — по одному на каждое фото */ ],
    "dispatch_recommendation":{ /* ModelResult */ }
  },
  "sources": [ /* Source — найденные регламенты */ ],
  "report": "## Итог\n...",          // Markdown-отчёт, который составила LLM
  "llm": { "provider": "primary", "model": "...", "latency_ms": 4100 }
}
```

Чат, созданный анализом, сразу содержит два сообщения: сообщение пользователя (сводка введённых данных) и сообщение ассистента (`report` вместе с `ml_results` и `sources`).

**Связь инцидента и чата.** У каждого инцидента ровно один чат: `incident.chat_id` ↔ `chat.incident_id`. Исходные данные, `features`, `feature_sources` и результаты моделей хранятся вместе с инцидентом. В контекст LLM в этом чате подставляются результаты **именно этого** инцидента.

**Повторный анализ.** Инцидент после анализа не меняется. Если данные уточнились, frontend предзаполняет форму из `GET /incidents/{id}` и отправляет новый `POST /incidents/analyze` с `parent_incident_id`. Получается новая версия (`version + 1`) со своим новым чатом, а старая версия и её чат остаются как есть.

| Метод | Путь | Ответ |
|---|---|---|
| GET | `/incidents` | `{items: IncidentShort[], total}` — история анализов пользователя |
| GET | `/incidents/{incident_id}` | `AnalyzeIncidentResponse` |

```json
// IncidentShort
{ "id": "uuid", "chat_id": "uuid", "version": 1, "parent_incident_id": null,
  "created_at": "...", "description": "первые 200 символов",
  "severity": 3, "message_class": "TI" }
```

### IncidentFeatures — признаки инцидента в «человеческом» виде

Это **наша собственная схема** в метрических единицах. Frontend строит форму **по ней**, а не по внутренним признакам модели. Перевод в 35 признаков модели 01 (°F, мили, `Weather_Condition` и т.д.) делает backend по таблице соответствия из `ml-contract.md`. Все поля необязательные (`null` = неизвестно).

Валидация: если значение выходит за диапазон, ответ 422 с именем поля в `details`. Неизвестные поля тоже дают 422.

| Поле | Тип и диапазон | Описание (подпись в форме) |
|---|---|---|
| `occurred_at` | datetime, не позже чем через 1 ч от текущего момента | Дата и время происшествия (местное время записывается со смещением, например `+03:00`) |
| `latitude` | number −90..90 | Широта (передаётся только вместе с `longitude`) |
| `longitude` | number −180..180 | Долгота |
| `state` | string, 2 латинские буквы | Штат США (`CA`, `NY`…) — особенность датасета |
| `weather` | enum | Погода: `clear`, `cloudy`, `rain`, `heavy_rain`, `snow`, `fog`, `thunderstorm`, `ice` |
| `temperature_c` | number −60..60 | Температура воздуха, °C |
| `humidity_pct` | number 0..100 | Влажность, % |
| `visibility_km` | number 0..50 | Видимость, км |
| `wind_speed_kmh` | number 0..200 | Скорость ветра, км/ч |
| `precipitation_mm` | number 0..300 | Осадки, мм |
| `is_daylight` | boolean | Светлое время суток (если не указано — вычисляется по времени и координатам) |
| `junction` | boolean | Перекрёсток / развязка |
| `traffic_signal` | boolean | Светофор |
| `crossing` | boolean | Пешеходный переход |
| `stop_sign` | boolean | Знак STOP |
| `roundabout` | boolean | Круговое движение |
| `railway` | boolean | Ж/д переезд |
| `vehicles_involved` | integer 0..100 | Число ТС |
| `injuries` | boolean | Есть пострадавшие |
| `road_blocked` | boolean | Дорога перекрыта |
| `hazmat` | boolean | Опасный груз / утечка топлива |

Последние четыре поля модель 01 не использует. Их используют модель рекомендаций 05 и LLM.

---

## 4. ML-модели

| `model_id` | № | Что делает |
|---|---|---|
| `accident_severity` | 01 | Категория Severity 1–4 (влияние ДТП на дорожное движение, по датасету US Accidents) |
| `message_classification` | 02 | Тип текстового сообщения: NT / TI / TCI |
| `car_damage` | 03 | Видимые повреждения автомобиля на фото, 6 классов |
| `accident_clustering` | 04 | Кластеры исторических ДТП (используется в «Аналитике») |
| `dispatch_recommendation` | 05 | Ранжированные рекомендации диспетчеру и похожие случаи |

### `GET /models` → `{items: ModelInfo[], total}`
### `GET /models/{model_id}` → `ModelInfo`

```json
// ModelInfo
{
  "model_id": "accident_severity",
  "number": "01",
  "title": "Классификация категории Severity",
  "version": "1.0.0",
  "status": "ready",                 // ready | stub (заглушка, модель ещё не готова) | error
  "algorithm": "CatBoostClassifier",
  "dataset": "US Accidents (March 2023), Kaggle",
  "metrics": { "accuracy": 0.849, "f1_macro": 0.537 },
  "classes": [ { "id": "1", "name": "Минимальное влияние на движение" } ],
  "limitations": ["Класс 4 распознаётся плохо (recall 0.05)"]
}
```

### `POST /models/{model_id}/predict` — прямой запуск модели (без LLM)

Нужен для кнопки «Запустить прогноз» и для отладки. Тело запроса зависит от модели:

| `model_id` | Тело запроса |
|---|---|
| `accident_severity` | `{ "features": IncidentFeatures }` |
| `message_classification` | `{ "text": "..." }` — текст на любом языке; если он не английский, backend переводит его через LLM |
| `car_damage` | `{ "file_id": "uuid" }` |
| `dispatch_recommendation` | `{ "features": IncidentFeatures, "severity": 3, "message_class": "TI", "damage": ["F_Crushed"], "top_k": 5 }` (все поля кроме `features` — необязательные) |
| `accident_clustering` | не поддерживается (404), используйте `/analytics/*` |

Ответ — `ModelResult`.

### ModelResult — единый формат результата модели

```json
{
  "model_id": "accident_severity",
  "model_version": "1.0.0",
  "status": "ok",          // ok | skipped | error
  "reason": null,          // для skipped и error — текст для пользователя
  "mock": false,           // true — фиктивный результат mock-режима, а НЕ прогноз модели
  "output": { /* зависит от model_id, см. ниже */ },
  "warnings": ["Неизвестны 9 из 35 признаков модели — прогноз менее надёжен"],
  "latency_ms": 12
}
```

Если `mock: true`, frontend обязан показать на карточке результата заметную плашку «ТЕСТОВЫЕ ДАННЫЕ».

Поле `output` для каждой модели:

```json
// accident_severity
{ "severity": 3,
  "severity_name": "Значительное влияние на движение",
  "probabilities": { "1": 0.02, "2": 0.41, "3": 0.52, "4": 0.05 },
  "features_known": 26, "features_total": 35,
  "features_missing": ["Source", "Pressure(in)", "Amenity"] }

// message_classification
{ "label": "TI",                          // NT | TI | TCI
  "label_name": "Дорожный инцидент",
  "probabilities": { "NT": 0.03, "TI": 0.91, "TCI": 0.06 },
  "translated_text": "Two cars collided at the intersection..."   // null, если исходный текст на английском
}

// car_damage
{ "file_id": "uuid",
  "label": "F_Crushed",
  "label_name": "Деформация передней части",
  "zone": "front",                        // front | rear
  "damage": "crushed",                    // breakage | crushed | normal
  "probabilities": { "F_Breakage": 0.1, "F_Crushed": 0.7, "F_Normal": 0.05,
                     "R_Breakage": 0.05, "R_Crushed": 0.05, "R_Normal": 0.05 } }

// dispatch_recommendation
{ "actions": [
    { "action_id": "call_emergency", "title": "Вызвать экстренные службы (103/101)",
      "score": 0.92, "reason": "Пострадавшие в 87% похожих случаев" }
  ],
  "similar_cases": [
    { "case_id": "A-123456", "similarity": 0.88,
      "summary": "2021-01-14, TX, Rain, Severity 3, перекрёсток" }
  ] }
```

Каталог `action_id` (черновик, утверждает ML): `call_emergency`, `dispatch_police`, `call_tow_truck`, `notify_road_service`, `organize_detour`, `inform_drivers`, `apply_regulation`.

---

## 5. Файлы

### `POST /files` (multipart)

Поля: `file` (сам файл), `purpose` (`image` | `table` | `document`).

| `purpose` | Форматы | Максимальный размер |
|---|---|---|
| `image` | `.jpg`, `.jpeg`, `.png` | 10 МБ |
| `table` | `.csv`, `.xlsx` | 10 МБ |
| `document` | `.pdf`, `.docx`, `.txt` | 20 МБ |

Ответ `201 FileRef`:
```json
{ "id": "uuid", "filename": "crash.jpg", "content_type": "image/jpeg",
  "size": 123456, "purpose": "image", "created_at": "..." }
```

### `GET /files/{file_id}` → содержимое файла

Доступно только владельцу. Так как нужен заголовок `Authorization`, frontend загружает картинку через `fetch` → `blob` → `URL.createObjectURL` (обычный `<img src>` не подойдёт).

Чтобы добавить документ в базу знаний, загружайте его не сюда, а через `/kb/documents` (раздел 6).

---

## 6. База знаний (RAG)

| Метод | Путь | Роль | Тело | Ответ |
|---|---|---|---|---|
| GET | `/kb/documents` | все | — | `{items: KbDocument[], total}` |
| POST | `/kb/documents` | admin | multipart: `file` (pdf/docx/txt, ≤20 МБ), `title` (необязательно) | `201 KbDocument` (индексация выполняется сразу, синхронно) |
| DELETE | `/kb/documents/{doc_id}` | admin | — | `204` |
| POST | `/kb/search` | все | `{ "query": "...", "top_k": 5 }` | `{items: Source[], total}` |

```json
// KbDocument
{ "id": "uuid", "title": "ПДД РФ", "filename": "pdd.pdf", "chunks": 412,
  "status": "indexed", "error": null, "created_at": "..." }   // status: indexed | failed

// Source — фрагмент документа, на который опирается ответ
{ "document_id": "uuid", "document_title": "Регламент диспетчера", "chunk_id": "uuid",
  "text": "При ДТП с пострадавшими диспетчер обязан...", "page": 12, "score": 0.83 }
```
`page` равен `null` для docx и txt; `score` — от 0 до 1, чем больше, тем ближе фрагмент к запросу.

---

## 7. Аналитика (модель 04)

Данные считаются заранее (это результат обучения модели 04). Backend только отдаёт их.

### `GET /analytics/clusters`
```json
{
  "model_version": "1.0.0",
  "algorithm": "KMeans",
  "metrics": { "silhouette": 0.41 },
  "total_points": 154568,
  "clusters": [
    { "cluster_id": 0, "name": "Ночные ДТП на трассах в плохую погоду",
      "size": 21000, "share": 0.136,
      "center": { "latitude": 34.05, "longitude": -118.24 },      // null, если координаты не участвуют в кластеризации
      "avg_severity": 2.4,
      "profile": [ { "feature": "Погода", "value": "Дождь", "share": 0.62 } ] }
  ]
}
```

### `GET /analytics/points?cluster_id=&severity=&limit=2000`
Выборка точек для карты; `limit` не больше 5000.
```json
{ "items": [ { "latitude": 34.05, "longitude": -118.24, "cluster_id": 0,
               "severity": 2, "occurred_at": "2021-03-01T08:00:00Z" } ],
  "total": 2000 }
```

### `GET /analytics/summary?cluster_id=`
Готовые агрегаты для графиков. Каждый ряд — `[{ "key": ..., "count": ... }]`.
```json
{ "total": 154568,
  "by_severity":  [ { "key": "2", "count": 120000 } ],
  "by_hour":      [ { "key": "0", "count": 3000 } ],
  "by_weekday":   [ { "key": "0", "count": 22000 } ],   // 0 = понедельник
  "by_weather":   [ { "key": "Дождь", "count": 9000 } ],
  "by_state":     [ { "key": "CA", "count": 35000 } ] }
```

---

## 8. LLM

### `GET /llm/providers`
```json
{ "items": [
    { "id": "primary",  "model": "deepseek-chat", "available": true },
    { "id": "fallback", "model": "gpt-4o-mini",   "available": true } ],
  "total": 2 }
```
Используется для переключателя «Модель: Авто / Основная / Запасная» (поле `llm` в запросах). В режиме `auto` запрос идёт в основную LLM, а при её недоступности — в запасную. Какая модель ответила, видно в `message.llm.provider`.

---

## 9. Администрирование (роль admin)

| Метод | Путь | Ответ |
|---|---|---|
| GET | `/admin/logs?limit&offset&user_id&status` | `{items: RequestLog[], total}` |
| GET | `/admin/stats` | `{ "requests": 120, "errors": 3, "avg_latency_ms": 3400, "llm_fallback_count": 5, "feedback": { "up": 20, "down": 4 } }` |
| POST | `/admin/eval/run` | `EvalRun` — прогон демонстрационных сценариев (синхронно, до нескольких минут) |
| GET | `/admin/eval/runs` | `{items: EvalRun[], total}` |

```json
// RequestLog
{ "id": "uuid", "created_at": "...", "user": "ivanov", "endpoint": "POST /chats/{id}/messages",
  "chat_id": "uuid", "query": "текст запроса (до 500 символов)", "status": "ok",   // ok | error
  "error": null, "llm_provider": "primary", "tools": ["accident_severity", "kb_search"],
  "latency_ms": 4200 }

// EvalRun
{ "id": "uuid", "created_at": "...", "total": 10, "passed": 8,
  "results": [
    { "scenario_id": "s01", "question": "...", "expected_tools": ["accident_severity", "kb_search"],
      "actual_tools": ["accident_severity", "kb_search"], "tools_ok": true,
      "keywords_ok": true, "passed": true, "answer_preview": "...", "latency_ms": 5100 } ] }
```

---

## 10. Служебное

`GET /health` (без авторизации):
```json
{ "status": "ok", "version": "0.1.0",
  "mock": { "llm": false, "ml": false },
  "models": { "accident_severity": "ready", "car_damage": "stub" },
  "llm": { "primary": true, "fallback": true },
  "kb": { "documents": 5, "chunks": 1200 } }
```

Документация Swagger доступна по адресу `/docs`, OpenAPI-схема — `/openapi.json`. Они генерируются backend автоматически и должны совпадать с этим документом.

---

## 11. Порядок работы frontend до готовности backend

Backend первым делом поднимает **mock-режим** (`MOCK_ML=true`, `MOCK_LLM=true`): все эндпоинты из этого документа отвечают правдоподобными фиктивными данными. Frontend работает с ним через `docker compose up`.

Правила mock-режима:
- **Те же схемы.** Ответы mock и реального backend проходят через одни и те же модели Pydantic. Совпадают все поля, статусы, id и формат ошибок.
- **Mock виден явно.** У каждого фиктивного `ModelResult` стоит `mock: true`. У ответа LLM — `llm.provider: "mock"`. Во всех ответах есть заголовок `X-Mock: true`. В `/health` поле `mock` показывает, что включено.
- **Ошибки тоже воспроизводятся.** Если в тексте сообщения есть `#error`, mock возвращает `502 llm_unavailable`; если есть `#skip`, все модели получают `skipped`. Так frontend может проверить обработку ошибок.
- **Mock запрещён в production.** При `APP_ENV=production` и включённом `MOCK_*` backend не стартует.
- **Реальные модели подключаются по одной.** Модель, для которой готов `predictor.py`, работает по-настоящему, остальные остаются заглушками. Контракт для frontend при этом не меняется.
