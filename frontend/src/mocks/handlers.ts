// MSW-обработчики по api-contract.md v0.2 (раздел 11, правила mock-режима).
// Триггеры: "#error" в тексте → 502 llm_unavailable, "#skip" → все модели skipped.
import { delay, http, HttpResponse } from 'msw';
import type {
  AnalyzeIncidentRequest,
  AnalyzeIncidentResponse,
  Chat,
  EvalRun,
  FileRef,
  IncidentShort,
  KbDocument,
  Message,
  ModelId,
  ModelResult,
  RequestLog,
  SendMessageRequest,
  User,
} from '../api/types';
import {
  CLUSTERS,
  KB_DOCS,
  MODELS,
  carDamageResult,
  messageClassResult,
  mockSources,
  mockSummary,
  now,
  recommendationResult,
  severityResult,
  skipped,
  uuid,
} from './data';

const B = '/api/v1';
const H = { 'X-Mock': 'true' };

const err = (status: number, code: string, message: string, details: Record<string, unknown> = {}) =>
  HttpResponse.json({ error: { code, message, details } }, { status, headers: H });
// 422 в формате контракта: details.fields = [{loc, message, type}]
const invalid = (message: string, loc: string, type = 'value_error') =>
  err(422, 'validation_error', message, { fields: [{ loc: `body.${loc}`, message, type }] });
const ok = <T,>(body: T, status = 200) =>
  HttpResponse.json(body as Record<string, unknown>, { status, headers: H });

// ---------- состояние ----------
const users = new Map<string, User & { password: string }>();
users.set('admin', {
  id: uuid(),
  username: 'admin',
  full_name: 'Администратор',
  role: 'admin',
  created_at: now(),
  password: 'admin123',
});
users.set('ivanov', {
  id: uuid(),
  username: 'ivanov',
  full_name: 'Иванов И.И.',
  role: 'dispatcher',
  created_at: now(),
  password: 'secret123',
});

const chats = new Map<string, Chat & { owner: string; messages: Message[] }>();
const files = new Map<string, FileRef & { blob: Blob }>();
const incidents = new Map<string, AnalyzeIncidentResponse & { owner: string; description: string; created_at: string }>();
const kb: KbDocument[] = [...KB_DOCS];
const logs: RequestLog[] = [];
const evalRuns: EvalRun[] = [];

function currentUser(req: Request): User | null {
  const m = /^Bearer mock-(.+)$/.exec(req.headers.get('Authorization') ?? '');
  const u = m ? users.get(m[1]) : undefined;
  if (!u) return null;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { password, ...pub } = u;
  return pub;
}
const publicChat = (c: Chat & { owner: string; messages: Message[] }): Chat => ({
  id: c.id,
  title: c.title,
  mode: c.mode,
  incident_id: c.incident_id,
  created_at: c.created_at,
  updated_at: c.updated_at,
  message_count: c.messages.length,
});

function emptyMsg(role: Message['role'], content: string, attachments: FileRef[] = []): Message {
  return {
    id: uuid(),
    role,
    content,
    attachments,
    created_at: now(),
    ml_results: role === 'user' ? null : [],
    sources: role === 'user' ? null : [],
    trace: role === 'user' ? null : [],
    llm: null,
    feedback: null,
  };
}

function log(user: User, endpoint: string, query: string, status: 'ok' | 'error', tools: string[], chat_id: string | null) {
  logs.unshift({
    id: uuid(),
    created_at: now(),
    user: user.username,
    endpoint,
    chat_id,
    query: query.slice(0, 500),
    status,
    error: status === 'error' ? 'llm_unavailable' : null,
    llm_provider: status === 'ok' ? 'mock' : null,
    tools,
    latency_ms: 1500 + Math.round(Math.random() * 3000),
  });
}

const paginate = <T,>(arr: T[], url: URL) => {
  const limit = Math.min(Number(url.searchParams.get('limit') ?? 50), 200);
  const offset = Number(url.searchParams.get('offset') ?? 0);
  return { items: arr.slice(offset, offset + limit), total: arr.length };
};

function fileRefs(ids: string[] = []): FileRef[] {
  return ids
    .map((id) => files.get(id))
    .filter(Boolean)
    .map((f) => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { blob, ...ref } = f!;
      return ref;
    });
}

// ---------- обработчики ----------
export const handlers = [
  http.get(`${B}/health`, () =>
    ok({
      status: 'ok',
      version: '0.1.0-mock',
      mock: { llm: true, ml: true },
      models: Object.fromEntries(MODELS.map((m) => [m.model_id, m.status])),
      llm: { primary: true, fallback: true },
      kb: { documents: kb.length, chunks: kb.reduce((s, d) => s + d.chunks, 0) },
    }),
  ),

  // 1. Авторизация
  http.post(`${B}/auth/register`, async ({ request }) => {
    await delay(300);
    const b = (await request.json()) as { username: string; password: string; full_name?: string };
    if (!/^[a-zA-Z0-9_]{3,32}$/.test(b.username ?? ''))
      return invalid('Логин: 3–32 символа a-z, 0-9, _', 'username', 'string_pattern_mismatch');
    if ((b.password ?? '').length < 6)
      return invalid('Пароль не короче 6 символов', 'password', 'string_too_short');
    if (users.has(b.username)) return err(409, 'conflict', 'Логин уже занят');
    const u = {
      id: uuid(),
      username: b.username,
      full_name: b.full_name ?? null,
      role: 'dispatcher' as const,
      created_at: now(),
      password: b.password,
    };
    users.set(u.username, u);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { password, ...pub } = u;
    return ok(pub, 201);
  }),
  http.post(`${B}/auth/login`, async ({ request }) => {
    await delay(300);
    const b = (await request.json()) as { username: string; password: string };
    const u = users.get(b.username);
    if (!u || u.password !== b.password) return err(401, 'unauthorized', 'Неверный логин или пароль');
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { password, ...pub } = u;
    return ok({ access_token: `mock-${u.username}`, token_type: 'bearer', expires_in: 86400, user: pub });
  }),
  http.get(`${B}/auth/me`, ({ request }) => {
    const u = currentUser(request);
    return u ? ok(u) : err(401, 'unauthorized', 'Сессия истекла, войдите заново');
  }),

  // 2. Чаты
  http.get(`${B}/chats`, ({ request }) => {
    const u = currentUser(request);
    if (!u) return err(401, 'unauthorized', 'Нет токена');
    const mine = [...chats.values()]
      .filter((c) => c.owner === u.id)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map(publicChat);
    return ok(paginate(mine, new URL(request.url)));
  }),
  http.post(`${B}/chats`, async ({ request }) => {
    const u = currentUser(request);
    if (!u) return err(401, 'unauthorized', 'Нет токена');
    const b = (await request.json().catch(() => ({}))) as { title?: string };
    const c = {
      id: uuid(),
      title: b.title ?? 'Новый диалог',
      mode: 'chat' as const,
      incident_id: null,
      created_at: now(),
      updated_at: now(),
      message_count: 0,
      owner: u.id,
      messages: [] as Message[],
    };
    chats.set(c.id, c);
    return ok(publicChat(c), 201);
  }),
  http.get(`${B}/chats/:id`, ({ request, params }) => {
    const u = currentUser(request);
    const c = chats.get(params.id as string);
    if (!u || !c || c.owner !== u.id) return err(404, 'not_found', 'Чат не найден');
    return ok({ ...publicChat(c), messages: c.messages });
  }),
  http.patch(`${B}/chats/:id`, async ({ request, params }) => {
    const u = currentUser(request);
    const c = chats.get(params.id as string);
    if (!u || !c || c.owner !== u.id) return err(404, 'not_found', 'Чат не найден');
    const b = (await request.json()) as { title: string };
    c.title = b.title;
    c.updated_at = now();
    return ok(publicChat(c));
  }),
  http.delete(`${B}/chats/:id`, ({ request, params }) => {
    const u = currentUser(request);
    const c = chats.get(params.id as string);
    if (!u || !c || c.owner !== u.id) return err(404, 'not_found', 'Чат не найден');
    chats.delete(c.id);
    return new HttpResponse(null, { status: 204, headers: H });
  }),
  http.delete(`${B}/chats/:id/messages`, ({ request, params }) => {
    const u = currentUser(request);
    const c = chats.get(params.id as string);
    if (!u || !c || c.owner !== u.id) return err(404, 'not_found', 'Чат не найден');
    c.messages = [];
    c.updated_at = now();
    return new HttpResponse(null, { status: 204, headers: H });
  }),
  http.get(`${B}/chats/:id/export`, ({ request, params }) => {
    const u = currentUser(request);
    const c = chats.get(params.id as string);
    if (!u || !c || c.owner !== u.id) return err(404, 'not_found', 'Чат не найден');
    const md =
      `# ${c.title}\n\n` +
      c.messages
        .map((m) => `**${m.role === 'user' ? 'Диспетчер' : 'Ассистент'}** (${m.created_at})\n\n${m.content}\n`)
        .join('\n---\n\n');
    return new HttpResponse(md, {
      headers: {
        ...H,
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="chat-${c.id}.md"`,
      },
    });
  }),
  http.post(`${B}/chats/:id/messages`, async ({ request, params }) => {
    const u = currentUser(request);
    const c = chats.get(params.id as string);
    if (!u || !c || c.owner !== u.id) return err(404, 'not_found', 'Чат не найден');
    const b = (await request.json()) as SendMessageRequest;
    if (!b.content || b.content.length > 4000)
      return invalid('Сообщение должно быть от 1 до 4000 символов', 'content', 'string_too_long');
    await delay(1200);
    if (b.content.includes('#error')) {
      log(u, 'POST /chats/{id}/messages', b.content, 'error', [], c.id);
      return err(502, 'llm_unavailable', 'Не ответили ни основная, ни запасная LLM');
    }
    const atts = fileRefs(b.attachments);
    const userMsg = emptyMsg('user', b.content, atts);
    const skip = b.content.includes('#skip');
    const images = atts.filter((a) => a.purpose === 'image');
    const tables = atts.filter((a) => a.purpose === 'table');

    const ml: ModelResult[] = skip
      ? [skipped('accident_severity', 'Недостаточно признаков: известно 1 из 3 необходимых')]
      : [messageClassResult(b.content), severityResult(), ...images.map((i) => carDamageResult(i.id)), recommendationResult()];
    const sources = skip ? [] : mockSources(b.content);
    const tools = [
      'message_classification',
      'accident_severity',
      ...images.map(() => 'car_damage'),
      'dispatch_recommendation',
      'kb_search',
      ...(tables.length ? ['table_query'] : []),
    ];

    const assistant: Message = {
      ...emptyMsg(
        'assistant',
        skip
          ? '### Недостаточно данных\nДля прогноза не хватает признаков. Уточните **время**, **место** и **погоду**.'
          : `### Оценка ситуации\nСообщение классифицировано как **дорожный инцидент**. Прогноз модели 01 — **Severity 3** (значительное влияние на движение).\n\n### Рекомендуемые действия\n1. Вызвать экстренные службы (103/101) — есть пострадавшие.\n2. Направить экипаж ДПС.\n3. Уведомить дорожную службу о гололёде.\n\n> Согласно *Регламенту действий диспетчера при ДТП* (стр. 12), вызов передаётся незамедлительно.${
              tables.length ? `\n\n### По таблице «${tables[0].filename}»\nВ файле 1 240 строк, чаще всего встречается Severity 2.` : ''
            }${images.length ? `\n\n### По фото\nНа ${images.length} фото обнаружена деформация передней части.` : ''}`,
      ),
      ml_results: ml,
      sources,
      trace: [
        { agent: 'router', tool: null, status: 'ok', duration_ms: 640, summary: 'Нужны: ml_agent, knowledge_agent' },
        ...(skip
          ? [{ agent: 'ml_agent' as const, tool: 'accident_severity', status: 'skipped' as const, duration_ms: 1, summary: 'Мало признаков' }]
          : [
              { agent: 'ml_agent' as const, tool: 'message_classification', status: 'ok' as const, duration_ms: 4, summary: 'TI (0.91)' },
              { agent: 'ml_agent' as const, tool: 'accident_severity', status: 'ok' as const, duration_ms: 35, summary: 'Severity = 3' },
              { agent: 'knowledge_agent' as const, tool: 'kb_search', status: 'ok' as const, duration_ms: 120, summary: `Найдено ${sources.length} фрагмента` },
            ]),
        ...(tables.length
          ? [{ agent: 'data_agent' as const, tool: 'table_query', status: 'ok' as const, duration_ms: 80, summary: 'Агрегаты по таблице' }]
          : []),
        { agent: 'final', tool: null, status: 'ok', duration_ms: 1800, summary: 'Ответ сформирован' },
      ],
      llm: {
        provider: 'mock',
        model: b.llm === 'fallback' ? 'mock-fallback' : 'mock-primary',
        latency_ms: 2310,
      },
    };
    if (c.messages.length === 0 && c.title === 'Новый диалог') c.title = b.content.slice(0, 50);
    c.messages.push(userMsg, assistant);
    c.updated_at = now();
    log(u, 'POST /chats/{id}/messages', b.content, 'ok', skip ? [] : tools, c.id);
    return ok({ user_message: userMsg, assistant_message: assistant });
  }),
  http.post(`${B}/messages/:id/feedback`, async ({ request, params }) => {
    const b = (await request.json()) as { rating: 1 | -1 };
    for (const c of chats.values()) {
      const m = c.messages.find((x) => x.id === params.id);
      if (m) {
        m.feedback = b.rating;
        return new HttpResponse(null, { status: 204, headers: H });
      }
    }
    return err(404, 'not_found', 'Сообщение не найдено');
  }),

  // 3. Инциденты
  http.post(`${B}/incidents/analyze`, async ({ request }) => {
    const u = currentUser(request);
    if (!u) return err(401, 'unauthorized', 'Нет токена');
    const b = (await request.json()) as AnalyzeIncidentRequest;
    if (!b.description && !b.features && !b.image_file_ids?.length)
      return err(422, 'validation_error', 'Нужно хотя бы одно из полей: description, features, image_file_ids', { fields: [] });
    const f = b.features ?? {};
    if (f.temperature_c != null && (f.temperature_c < -60 || f.temperature_c > 60))
      return invalid('Температура вне диапазона −60..60', 'features.temperature_c', 'less_than_equal');
    await delay(1800);
    const text = b.description ?? '';
    if (text.includes('#error')) return err(502, 'llm_unavailable', 'Не ответили ни основная, ни запасная LLM');
    const skip = text.includes('#skip');

    const features = { ...f };
    const feature_sources: AnalyzeIncidentResponse['feature_sources'] = {};
    for (const k of Object.keys(f) as (keyof typeof f)[]) if (f[k] != null) feature_sources[k] = 'form';
    if (b.extract_features && text) {
      if (features.weather == null && /гололёд|гололед/i.test(text)) {
        features.weather = 'ice';
        feature_sources.weather = 'text';
      }
      if (features.injuries == null && /пострадав/i.test(text)) {
        features.injuries = true;
        feature_sources.injuries = 'text';
      }
      if (features.vehicles_involved == null && /столкнул/i.test(text)) {
        features.vehicles_involved = 2;
        feature_sources.vehicles_involved = 'text';
      }
    }
    if (features.occurred_at == null) {
      features.occurred_at = now();
      feature_sources.occurred_at = 'computed';
    }
    if (b.enrich_weather && features.latitude != null && features.temperature_c == null) {
      features.temperature_c = -3.5;
      feature_sources.temperature_c = 'external';
      features.wind_speed_kmh = 14;
      feature_sources.wind_speed_kmh = 'external';
    }
    if (features.is_daylight == null) {
      features.is_daylight = false;
      feature_sources.is_daylight = 'computed';
    }

    const imgs = b.image_file_ids ?? [];
    const results: AnalyzeIncidentResponse['results'] = skip
      ? {
          message_classification: skipped('message_classification', 'Нет описания'),
          accident_severity: skipped('accident_severity', 'Известно меньше 3 признаков'),
          car_damage: [],
          dispatch_recommendation: skipped('dispatch_recommendation', 'Не отработала ни одна модель'),
        }
      : {
          message_classification: text ? messageClassResult(text) : skipped('message_classification', 'Нет описания'),
          accident_severity: severityResult(),
          car_damage: imgs.map(carDamageResult),
          dispatch_recommendation: recommendationResult(),
        };

    const parent = b.parent_incident_id ? incidents.get(b.parent_incident_id) : undefined;
    const incident_id = uuid();
    const chat_id = uuid();
    const resp: AnalyzeIncidentResponse = {
      incident_id,
      version: parent ? parent.version + 1 : 1,
      parent_incident_id: parent?.incident_id ?? null,
      chat_id,
      features,
      feature_sources,
      results,
      sources: skip ? [] : mockSources(text, 3),
      report: skip
        ? '## Итог\nДанных недостаточно для прогноза.'
        : '## Итог\nПрогноз — **Severity 3**: значительное влияние на движение.\n\n## Что сделать\n1. Вызвать 103 — есть пострадавшие.\n2. Направить экипаж ДПС.\n3. Запросить у дорожной службы обработку покрытия.\n\n## Ограничения\nМодель 01 плохо распознаёт класс 4 — при признаках тяжёлого ДТП перестрахуйтесь.',
      llm: { provider: 'mock', model: 'mock-primary', latency_ms: 4100 },
    };
    const created_at = now();
    incidents.set(incident_id, { ...resp, owner: u.id, description: text, created_at });
    const userMsg = emptyMsg('user', `**Анализ инцидента**\n\n${text || '(без описания)'}`, fileRefs(imgs));
    const asMsg: Message = {
      ...emptyMsg('assistant', resp.report),
      ml_results: [results.message_classification, results.accident_severity, ...results.car_damage, results.dispatch_recommendation],
      sources: resp.sources,
      llm: resp.llm,
    };
    chats.set(chat_id, {
      id: chat_id,
      title: `Инцидент v${resp.version}: ${(text || 'без описания').slice(0, 40)}`,
      mode: 'incident',
      incident_id,
      created_at,
      updated_at: created_at,
      message_count: 2,
      owner: u.id,
      messages: [userMsg, asMsg],
    });
    log(u, 'POST /incidents/analyze', text, 'ok', ['message_classification', 'accident_severity', 'kb_search'], chat_id);
    return ok(resp);
  }),
  http.get(`${B}/incidents`, ({ request }) => {
    const u = currentUser(request);
    if (!u) return err(401, 'unauthorized', 'Нет токена');
    const list: IncidentShort[] = [...incidents.values()]
      .filter((i) => i.owner === u.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((i) => ({
        id: i.incident_id,
        chat_id: i.chat_id,
        version: i.version,
        parent_incident_id: i.parent_incident_id,
        created_at: i.created_at,
        description: i.description.slice(0, 200),
        severity: (i.results.accident_severity.output as { severity?: number } | null)?.severity ?? null,
        message_class: (i.results.message_classification.output as { label?: string } | null)?.label ?? null,
      }));
    return ok(paginate(list, new URL(request.url)));
  }),
  http.get(`${B}/incidents/:id`, ({ request, params }) => {
    const u = currentUser(request);
    const i = incidents.get(params.id as string);
    if (!u || !i || i.owner !== u.id) return err(404, 'not_found', 'Инцидент не найден');
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { owner, description, created_at, ...resp } = i;
    return ok(resp);
  }),

  // 4. Модели
  http.get(`${B}/models`, () => ok({ items: MODELS, total: MODELS.length })),
  http.get(`${B}/models/:id`, ({ params }) => {
    const m = MODELS.find((x) => x.model_id === params.id);
    return m ? ok(m) : err(404, 'not_found', 'Модель не найдена');
  }),
  http.post(`${B}/models/:id/predict`, async ({ request, params }) => {
    await delay(500);
    const id = params.id as ModelId;
    const b = (await request.json()) as Record<string, unknown>;
    switch (id) {
      case 'accident_severity':
        return ok(severityResult());
      case 'message_classification':
        if (typeof b.text !== 'string' || !b.text.trim())
          return invalid('Поле text обязательно', 'text', 'missing');
        return ok(messageClassResult(b.text));
      case 'car_damage':
        if (!b.file_id) return invalid('Поле file_id обязательно', 'file_id', 'missing');
        return ok(carDamageResult(b.file_id as string));
      case 'dispatch_recommendation':
        return ok(recommendationResult());
      default:
        return err(404, 'not_found', 'Прямой запуск не поддерживается, используйте /analytics/*');
    }
  }),

  // 5. Файлы
  http.post(`${B}/files`, async ({ request }) => {
    const u = currentUser(request);
    if (!u) return err(401, 'unauthorized', 'Нет токена');
    const fd = await request.formData();
    const file = fd.get('file') as File | null;
    const purpose = fd.get('purpose') as FileRef['purpose'];
    if (!file) return err(400, 'bad_request', 'Нет файла');
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const allowed: Record<string, string[]> = {
      image: ['jpg', 'jpeg', 'png'],
      table: ['csv', 'xlsx'],
      document: ['pdf', 'docx', 'txt'],
    };
    const limit = purpose === 'document' ? 20 : 10;
    if (!allowed[purpose]?.includes(ext)) return err(415, 'unsupported_file_type', `Формат .${ext} не поддерживается`);
    if (file.size > limit * 1024 * 1024) return err(413, 'file_too_large', `Файл больше ${limit} МБ`);
    const ref: FileRef = {
      id: uuid(),
      filename: file.name,
      content_type: file.type,
      size: file.size,
      purpose,
      created_at: now(),
    };
    files.set(ref.id, { ...ref, blob: file });
    return ok(ref, 201);
  }),
  http.get(`${B}/files/:id`, ({ params }) => {
    const f = files.get(params.id as string);
    if (!f) return err(404, 'not_found', 'Файл не найден');
    return new HttpResponse(f.blob, { headers: { ...H, 'Content-Type': f.content_type } });
  }),

  // 6. База знаний
  http.get(`${B}/kb/documents`, () => ok({ items: kb, total: kb.length })),
  http.post(`${B}/kb/documents`, async ({ request }) => {
    const u = currentUser(request);
    if (u?.role !== 'admin') return err(403, 'forbidden', 'Нужна роль администратора');
    const fd = await request.formData();
    const file = fd.get('file') as File;
    await delay(1000);
    const doc: KbDocument = {
      id: uuid(),
      title: (fd.get('title') as string) || file.name.replace(/\.[^.]+$/, ''),
      filename: file.name,
      chunks: Math.max(1, Math.round(file.size / 650)),
      status: 'indexed',
      error: null,
      created_at: now(),
    };
    kb.unshift(doc);
    return ok(doc, 201);
  }),
  http.delete(`${B}/kb/documents/:id`, ({ request, params }) => {
    const u = currentUser(request);
    if (u?.role !== 'admin') return err(403, 'forbidden', 'Нужна роль администратора');
    const i = kb.findIndex((d) => d.id === params.id);
    if (i < 0) return err(404, 'not_found', 'Документ не найден');
    kb.splice(i, 1);
    return new HttpResponse(null, { status: 204, headers: H });
  }),
  http.post(`${B}/kb/search`, async ({ request }) => {
    const b = (await request.json()) as { query: string; top_k?: number };
    await delay(400);
    const items = mockSources(b.query, Math.min(b.top_k ?? 5, 4));
    return ok({ items, total: items.length });
  }),

  // 7. Аналитика
  http.get(`${B}/analytics/clusters`, () => ok(CLUSTERS)),
  http.get(`${B}/analytics/points`, ({ request }) => {
    const url = new URL(request.url);
    const cid = url.searchParams.get('cluster_id');
    const sev = url.searchParams.get('severity');
    const limit = Math.min(Number(url.searchParams.get('limit') ?? 2000), 5000);
    let seed = 42;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const pts = [];
    for (let i = 0; i < 1500; i++) {
      const c = CLUSTERS.clusters[i % CLUSTERS.clusters.length];
      const s = 1 + Math.min(3, Math.floor(rnd() * rnd() * 5));
      pts.push({
        latitude: c.center!.latitude + (rnd() - 0.5) * 6,
        longitude: c.center!.longitude + (rnd() - 0.5) * 8,
        cluster_id: c.cluster_id,
        severity: s,
        occurred_at: '2021-03-01T08:00:00Z',
      });
    }
    const items = pts
      .filter((p) => (cid ? p.cluster_id === Number(cid) : true))
      .filter((p) => (sev ? p.severity === Number(sev) : true))
      .slice(0, limit);
    return ok({ items, total: items.length });
  }),
  http.get(`${B}/analytics/summary`, ({ request }) => {
    const cid = new URL(request.url).searchParams.get('cluster_id');
    return ok(mockSummary(cid ? Number(cid) : null));
  }),

  // 8. LLM
  http.get(`${B}/llm/providers`, () =>
    ok({
      items: [
        { id: 'primary', model: 'GigaChat', available: true },
        { id: 'fallback', model: 'qwen2.5:7b (Ollama)', available: true },
      ],
      total: 2,
    }),
  ),

  // 9. Админ
  http.get(`${B}/admin/logs`, ({ request }) => {
    const u = currentUser(request);
    if (u?.role !== 'admin') return err(403, 'forbidden', 'Нужна роль администратора');
    const url = new URL(request.url);
    const st = url.searchParams.get('status');
    return ok(paginate(st ? logs.filter((l) => l.status === st) : logs, url));
  }),
  http.get(`${B}/admin/stats`, ({ request }) => {
    const u = currentUser(request);
    if (u?.role !== 'admin') return err(403, 'forbidden', 'Нужна роль администратора');
    let up = 0;
    let down = 0;
    for (const c of chats.values())
      for (const m of c.messages) {
        if (m.feedback === 1) up++;
        if (m.feedback === -1) down++;
      }
    return ok({
      requests: logs.length,
      errors: logs.filter((l) => l.status === 'error').length,
      avg_latency_ms: logs.length ? Math.round(logs.reduce((s, l) => s + l.latency_ms, 0) / logs.length) : 0,
      llm_fallback_count: 0,
      feedback: { up, down },
    });
  }),
  http.post(`${B}/admin/eval/run`, async ({ request }) => {
    const u = currentUser(request);
    if (u?.role !== 'admin') return err(403, 'forbidden', 'Нужна роль администратора');
    await delay(2500);
    const scenarios = [
      ['s01', 'ДТП на перекрёстке, есть пострадавший. Что делать?', ['accident_severity', 'kb_search']],
      ['s02', 'Какой регламент при утечке топлива?', ['kb_search']],
      ['s03', 'Какая сейчас погода в Нью-Йорке?', ['weather_now']],
      ['s04', 'Сколько ДТП в Калифорнии ночью?', ['accident_stats']],
      ['s05', 'Accident on I-95, two lanes blocked', ['message_classification', 'kb_search']],
    ] as const;
    const results = scenarios.map(([id, q, tools], i) => ({
      scenario_id: id,
      question: q,
      expected_tools: [...tools],
      actual_tools: i === 3 ? ['table_query'] : [...tools],
      tools_ok: i !== 3,
      keywords_ok: true,
      passed: i !== 3,
      answer_preview: 'Рекомендуется…',
      latency_ms: 3000 + i * 400,
    }));
    const run: EvalRun = {
      id: uuid(),
      created_at: now(),
      total: results.length,
      passed: results.filter((r) => r.passed).length,
      results,
    };
    evalRuns.unshift(run);
    return ok(run);
  }),
  http.get(`${B}/admin/eval/runs`, () => ok({ items: evalRuns, total: evalRuns.length })),
];
