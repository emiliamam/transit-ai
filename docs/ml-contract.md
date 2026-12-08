# TransitAI — ML-контракт (ML ↔ backend)

Версия: 0.2 (черновик, 2026-12-08).

Изменения в 0.2: учтены замечания ML. Предиктор получил `load()`, `metadata` и `schema_version`; в папке модели теперь `requirements.txt`, `README.md` и `examples.json` со smoke-кейсами; добавлена таблица соответствия `IncidentFeatures` → 35 признаков модели 01; описаны правила окружения.

Главный принцип: **предобработка — часть модели.** Backend не повторяет логику ноутбуков. Он передаёт модели вход в согласованном формате и получает готовый результат.

## 1. Структура папки модели

```
models/
  requirements.txt          # общий файл с точными версиями (собирается из файлов моделей, см. раздел 6)
  classification/           # 01 accident_severity
    predictor.py
    metadata.json
    requirements.txt
    README.md               # 5–10 строк: что за модель и пример вызова
    examples.json           # smoke-кейсы (раздел 5)
    catboost_accident_severity.cbm
  nlp/                      # 02 message_classification — та же структура + tfidf_vectorizer.pkl, sgd_classifier.pkl
  cv/                       # 03 car_damage
  clustering/               # 04 accident_clustering (особый случай, раздел 4)
  recommendation/           # 05 dispatch_recommendation
```

## 2. Интерфейс `predictor.py`

```python
from pathlib import Path

SCHEMA_VERSION = "1"   # версия формата входа и выхода; меняется при несовместимом изменении

class Predictor:
    def __init__(self, model_dir: Path) -> None:
        self.model_dir = model_dir

    def load(self) -> None:
        """Загрузить веса, энкодеры и metadata.json. Вызывается один раз при старте backend."""

    @property
    def metadata(self) -> dict:
        """Содержимое metadata.json (после load())."""

    def predict(self, data: dict) -> dict:
        """Один прогноз: вход в согласованном формате → результат. Предобработка выполняется внутри."""
```

Правила:
- **Нет сети и внешних путей.** Нельзя обращаться к сети, Google Drive, Colab или абсолютным путям. Все файлы читаются только из `model_dir`.
- **Ничего не печатает в stdout.** Для сообщений используйте `logging`.
- **Ошибки:**
  - некорректный вход (не тот тип, вне диапазона, нет обязательного поля) → `ValueError("понятное сообщение")`;
  - пропуски и **неизвестные категории — не ошибка.** Модель обрабатывает их так же, как при обучении (раздел 3).
- **Ответ — обычные типы Python** (`int`, `float`, `str`, `list`, `dict`), без numpy.
- **CPU.** Один прогноз выполняется меньше чем за 1 с.
- **Версия схемы.** Backend знает, какую версию схемы ожидает для каждой модели. Если `SCHEMA_VERSION` не совпадает, модель получает статус `error`, а в лог пишется понятная причина. В этом случае backend не падает: модель просто отключается.

`metadata.json`:
```json
{
  "model_id": "accident_severity",
  "version": "1.0.0",
  "schema_version": "1",
  "title": "Классификация категории Severity",
  "algorithm": "CatBoostClassifier",
  "dataset": "US Accidents (March 2023), Kaggle",
  "trained_with": { "python": "3.12.x", "catboost": "1.2.x", "scikit-learn": "1.x", "numpy": "x" },
  "metrics": { "accuracy": 0.849, "f1_macro": 0.537, "per_class": { "1": { "precision": 0.70, "recall": 0.46, "f1": 0.55 } } },
  "classes": [ { "id": "1", "name": "Минимальное влияние на движение" } ],
  "limitations": ["Класс 4 распознаётся плохо (recall 0.05)"]
}
```
Поля `metrics`, `classes` и `limitations` backend отдаёт во frontend как есть, поэтому `name` и `limitations` пишутся по-русски.

## 3. Модель 01: таблица соответствия `IncidentFeatures` → признаки модели

Здесь **Backend** заполняет входной словарь модели. Описание `IncidentFeatures` — в `api-contract.md`.

### Правило для отсутствующих значений

Когда признак неизвестен, backend **не передаёт ключ**, а `predictor.py` делает с ним то же, что делалось при обучении:
- числовой признак → `NaN` (CatBoost обрабатывает его сам, при обучении такие пропуски тоже были);
- категориальный → `"Unknown"`.

Backend подставляет конкретное значение только там, где в таблице явно указано «подстановка». Каждую такую подстановку **ML должен подтвердить**: что это допустимо и как сильно она влияет на качество.

Порядок источников: **форма → текст (LLM) → вычисление или внешний источник (Open-Meteo) → пропуск**.

Типы источников в таблице:
- **П** — прямое соответствие (поле из `IncidentFeatures`, иногда с переводом единиц);
- **В** — вычисляется из других полей;
- **Вн** — берётся из внешнего источника: Open-Meteo по `latitude`/`longitude`/`occurred_at`, если стоит `enrich_weather`;
- **О** — отсутствует в реальном процессе.

| # | Признак модели | Тип | Источник | Правило | Если нет данных | Нужно подтверждение ML |
|---|---|---|---|---|---|---|
| 1 | `Source` | кат. | О | — | `"Unknown"` (значение, которого не было в train) | **Да:** переобучить без `Source` (раздел 3.1) |
| 2 | `Start_Lat` | числ. | П | `latitude` | NaN | |
| 3 | `Start_Lng` | числ. | П | `longitude` | NaN | |
| 4 | `State` | кат. | П | `state` | `"Unknown"` | |
| 5 | `Timezone` | кат. | В | по `state`: таблица «штат → `US/Eastern`, `US/Central`, `US/Mountain`, `US/Pacific`» | `"Unknown"` | Да: точное написание 4 значений |
| 6 | `Temperature(F)` | числ. | П / Вн | `temperature_c × 9/5 + 32` | NaN | |
| 7 | `Wind_Chill(F)` | числ. | В | формула NWS по температуре и ветру, если t ≤ 10 °C и ветер > 4.8 км/ч; иначе равно температуре | NaN | **Да:** так ли заполнено в датасете (в train 26% пропусков) |
| 8 | `Humidity(%)` | числ. | П / Вн | `humidity_pct` | NaN | |
| 9 | `Pressure(in)` | числ. | Вн | Open-Meteo: гПа × 0.02953 | NaN | |
| 10 | `Visibility(mi)` | числ. | П / Вн | `visibility_km / 1.609` | NaN | |
| 11 | `Wind_Direction` | кат. | Вн | Open-Meteo: градусы → 16 румбов (`N`, `NNE` … `NNW`); `CALM`, если ветер < 1 км/ч | `"Unknown"` | **Да:** в датасете 24 значения, нужен точный список |
| 12 | `Wind_Speed(mph)` | числ. | П / Вн | `wind_speed_kmh / 1.609` | NaN | |
| 13 | `Precipitation(in)` | числ. | П / Вн | `precipitation_mm / 25.4` | NaN | |
| 14 | `Weather_Condition` | кат. | П / Вн | `weather` → строка датасета: `clear→"Clear"`, `cloudy→"Cloudy"`, `rain→"Rain"`, `heavy_rain→"Heavy Rain"`, `snow→"Snow"`, `fog→"Fog"`, `thunderstorm→"Thunderstorm"`, `ice→"Light Freezing Rain"`; из Open-Meteo — по коду WMO | `"Unknown"` | **Да:** выгрузить 85 значений и проверить маппинг |
| 15 | `Amenity` | кат. (bool) | О | — | подстановка `"False"` | **Да** |
| 16 | `Bump` | кат. (bool) | О | — | подстановка `"False"` | **Да** |
| 17 | `Crossing` | кат. (bool) | П | `crossing` → `"True"`/`"False"` | подстановка `"False"` | **Да** |
| 18 | `Give_Way` | кат. (bool) | О | — | подстановка `"False"` | **Да** |
| 19 | `Junction` | кат. (bool) | П | `junction` | подстановка `"False"` | **Да** |
| 20 | `No_Exit` | кат. (bool) | О | — | подстановка `"False"` | **Да** |
| 21 | `Railway` | кат. (bool) | П | `railway` | подстановка `"False"` | **Да** |
| 22 | `Roundabout` | кат. (bool) | П | `roundabout` | подстановка `"False"` | **Да** |
| 23 | `Station` | кат. (bool) | О | — | подстановка `"False"` | **Да** |
| 24 | `Stop` | кат. (bool) | П | `stop_sign` | подстановка `"False"` | **Да** |
| 25 | `Traffic_Calming` | кат. (bool) | О | — | подстановка `"False"` | **Да** |
| 26 | `Traffic_Signal` | кат. (bool) | П | `traffic_signal` | подстановка `"False"` | **Да** |
| 27 | `Sunrise_Sunset` | кат. | В | по `occurred_at` и координатам, библиотека `astral` (`"Day"`/`"Night"`); без координат — из `is_daylight` | `"Unknown"` | |
| 28 | `Civil_Twilight` | кат. | В | так же, по углу солнца −6° | `"Unknown"` | |
| 29 | `Nautical_Twilight` | кат. | В | так же, по углу −12° | `"Unknown"` | |
| 30 | `Astronomical_Twilight` | кат. | В | так же, по углу −18° | `"Unknown"` | |
| 31 | `Year` | числ. | В | из `occurred_at` (местное время) | время запроса* | Да: 2026 год вне диапазона обучения (2016–2023) |
| 32 | `Month` | числ. | В | из `occurred_at` | время запроса* | |
| 33 | `Day` | числ. | В | из `occurred_at` | время запроса* | |
| 34 | `Hour` | числ. | В | из `occurred_at` | время запроса* | |
| 35 | `DayOfWeek` | числ. | В | из `occurred_at`, 0 = понедельник (как `dt.dayofweek` в pandas) | время запроса* | |

\* Диспетчер сообщает о текущем происшествии, поэтому если время не указано, берётся момент запроса. В `feature_sources` оно помечается как `computed`.

Булевы признаки в датасете хранятся как `bool` и после `astype(str)` превращаются в `"True"`/`"False"`. Пропусков у них в train не было, поэтому `"Unknown"` модель не видела; отсюда и подстановка `"False"` — самое частое значение.

Модель запускается, если известно хотя бы 3 признака, которые пришли **не из подстановки**: источник П, В или Вн, без учёта времени по умолчанию. Список недостающих признаков возвращается в `features_missing`, а при большом числе пропусков в ответ добавляется предупреждение.

### 3.1. Эксперименты для ML по модели 01 (для отчёта)

1. **Без `Source`.** Переобучить модель без этого признака и сравнить с текущей: accuracy, macro-F1, precision/recall/F1 по каждому классу.
2. **Влияние подстановок.** На test-выборке заменить признаки с источником «О» на значения по правилу из таблицы выше и посмотреть, насколько упадут метрики. Это и есть «оценка влияния на качество».
3. **Предложение по выбору итоговой модели.** В ноутбуке у CatBoost с `auto_class_weights='Balanced'` recall класса 4 равен 0.71, а у сохранённой модели без весов — 0.05 (accuracy при этом 0.65 против 0.85). Для диспетчера пропустить тяжёлое ДТП хуже, чем перестраховаться. Стоит сравнить оба варианта или подобрать порог и обосновать выбор в отчёте.

## 4. Вход и выход по моделям

### 01 `accident_severity` — `models/classification/`
- **Вход:** `{"features": {<имя признака модели>: значение, ...}}` — неизвестные признаки просто отсутствуют в словаре (раздел 3).
- **Выход:** `{"severity": 3, "probabilities": {"1": 0.02, "2": 0.41, "3": 0.52, "4": 0.05}}`

### 02 `message_classification` — `models/nlp/`
- **Вход:** `{"text": "Accident on I-95 northbound, two lanes blocked"}` — английский текст. Перевод с других языков делает backend через LLM. Функция `clean_text` вызывается внутри `predict`.
- **Выход:** `{"label": "TI", "label_id": 1, "probabilities": {"NT": 0.03, "TI": 0.91, "TCI": 0.06}}` — вероятности берутся из `predict_proba` (у `modified_huber` он есть).
- Пустой текст или не строка → `ValueError`.

### 03 `car_damage` — `models/cv/`
- **Вход:** `{"image_path": "/data/files/<uuid>.jpg"}` — jpg или png. Чтение, приведение к RGB, resize с padding и нормализация выполняются внутри.
- **Выход:** `{"label": "F_Crushed", "probabilities": {"F_Breakage": 0.1, "F_Crushed": 0.7, "F_Normal": 0.05, "R_Breakage": 0.05, "R_Crushed": 0.05, "R_Normal": 0.05}}`
- Файл не читается или это не изображение → `ValueError`.

### 04 `accident_clustering` — `models/clustering/`
Онлайн-прогноз не нужен, поэтому `predictor.py` для этой модели не требуется. ML поставляет готовые файлы:

| Файл | Содержимое |
|---|---|
| `metadata.json` | `algorithm`, `metrics` (`silhouette`…), `version`, `schema_version` |
| `clusters.json` | `[{cluster_id, name, size, share, center: {latitude, longitude} или null, avg_severity, profile: [{feature, value, share}]}]` — `name` и `profile` на русском |
| `points.csv` | выборка не больше 50 000 строк: `latitude,longitude,cluster_id,severity,occurred_at,weather,state,hour,weekday` |

### 05 `dispatch_recommendation` — `models/recommendation/`
- **Вход:** `{"features": {...IncidentFeatures...}, "severity": 3 | None, "message_class": "TI" | None, "damage": ["F_Crushed"], "top_k": 5}`
- **Выход:**
  ```json
  {"actions": [{"action_id": "call_emergency", "score": 0.92, "reason": "Пострадавшие в 87% похожих случаев"}],
   "similar_cases": [{"case_id": "A-123456", "similarity": 0.88, "summary": "2021-01-14, TX, Rain, Severity 3, перекрёсток"}]}
  ```
  Список отсортирован по `score` (от 0 до 1). Каталог действий лежит в `metadata.json → actions: [{action_id, title}]`.
- **Предложение по данным:** разметить исторические случаи действиями по экспертным правилам, затем рекомендовать через kNN по похожим случаям с ранжированием. Происхождение разметки описать в отчёте.

## 5. Smoke-тесты

ML кладёт в папку каждой модели `examples.json`:
```json
[
  { "name": "valid_full",       "input": { "...": "..." }, "expect": { "label": "TI" } },
  { "name": "missing_fields",   "input": { "...": "..." }, "expect": "ok" },
  { "name": "unknown_category", "input": { "...": "..." }, "expect": "ok" },
  { "name": "invalid_input",    "input": { "text": 123 },  "expect": "ValueError" }
]
```

`expect` принимает три вида значений:
- `"ok"` — прогноз выполнился и ответ имеет нужную структуру;
- `"ValueError"` — ожидается ошибка валидации;
- словарь — эти поля ответа должны совпасть.

Backend пишет **один общий тест** `backend/tests/test_models_smoke.py`. Он проходит по всем моделям и для каждой проверяет:
1. `load()` выполняется без ошибок;
2. все кейсы из `examples.json` дают ожидаемый результат;
3. ответ соответствует схеме выхода (раздел 4).

Тест запускается **внутри Docker-образа** командой `docker compose run backend pytest`, то есть в том же окружении, где модели работают на защите.

## 6. Окружение и версии

- **Один Python-процесс и один образ.** Отдельные сервисы для моделей — лишняя сложность для курсовой. Выносить модель отдельно будем только при реальном конфликте зависимостей, который не решается подбором версий.
- **Версия Python в образе совпадает с той, на которой обучали модели (Colab).** Pickle-файлы надёжно читаются только в той же связке версий Python, numpy и scikit-learn.
- **Что нужно от ML:** в Colab выполнить
  ```
  !python --version
  !pip freeze | grep -iE "scikit-learn|numpy|scipy|catboost|pandas|tensorflow|keras|joblib"
  ```
  Результат положить в `requirements.txt` каждой модели и в `metadata.json → trained_with`.
- Общий `models/requirements.txt` собирается из файлов моделей. Если версии конфликтуют, решаем вместе. Версии зависимостей входят в версию артефакта: сменилась версия библиотеки — поднимается `version` модели.

## 7. Чек-лист передачи (ML)

- [ ] Версии окружения из Colab (раздел 6)
- [ ] 01:
  - [ ] ответы по колонке «Нужно подтверждение ML» в таблице раздела 3;
  - [ ] эксперименты из раздела 3.1;
  - [ ] `predictor.py`, `metadata.json`, `examples.json`, `requirements.txt`, `README.md`
- [ ] 02: `predictor.py`, `metadata.json`, `examples.json`, `requirements.txt`, `README.md`
- [ ] 03: финальная модель `.keras` и тот же комплект файлов
- [ ] 04: `clusters.json`, `points.csv`, `metadata.json`
- [ ] 05: каталог действий и полный комплект файлов
- [ ] Сроки: 01–02 — ?, 03 — ?, 04–05 — ?

Backend со своей стороны может сам написать черновики `predictor.py` для 01 и 02 по коду ноутбуков. ML их проверяет и подтверждает. Так быстрее.
