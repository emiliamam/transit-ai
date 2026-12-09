import type { ApiErrorBody } from './types';

export const API_BASE = '/api/v1';
const TOKEN_KEY = 'transitai.token';
// Контракт: чат и анализ инцидента могут идти до 60 с, фронт ждёт 120 с.
const DEFAULT_TIMEOUT_MS = 120_000;

export class ApiError extends Error {
  status: number;
  code: string;
  details: Record<string, unknown>;
  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

let onUnauthorized: () => void = () => {};
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

type Body = Record<string, unknown> | unknown[] | FormData | undefined;

interface RequestOptions {
  method?: string;
  body?: Body;
  query?: Record<string, string | number | boolean | null | undefined>;
  timeoutMs?: number;
  raw?: boolean; // вернуть Response (для файлов и экспорта)
}

function buildUrl(path: string, query?: RequestOptions['query']) {
  const url = new URL(API_BASE + path, window.location.origin);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    }
  }
  return url.toString();
}

async function parseError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as ApiErrorBody;
    if (body?.error) {
      return new ApiError(res.status, body.error.code, body.error.message, body.error.details ?? {});
    }
  } catch {
    /* тело не JSON */
  }
  return new ApiError(res.status, 'internal_error', `Ошибка сервера (${res.status})`);
}

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  let body: BodyInit | undefined;
  if (opts.body instanceof FormData) {
    body = opts.body;
  } else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(buildUrl(path, opts.query), {
      method: opts.method ?? (body ? 'POST' : 'GET'),
      headers,
      body,
      signal: ctrl.signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') {
      throw new ApiError(0, 'timeout', 'Сервер не ответил за отведённое время');
    }
    throw new ApiError(0, 'network_error', 'Нет соединения с сервером');
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    const err = await parseError(res);
    if (res.status === 401 && token) {
      tokenStore.clear();
      onUnauthorized();
    }
    throw err;
  }
  if (opts.raw) return res as unknown as T;
  if (res.status === 204) return undefined as T;
  const ct = res.headers.get('content-type') ?? '';
  return (ct.includes('application/json') ? res.json() : res.text()) as Promise<T>;
}

/** Скачать ответ как файл (нужен Bearer, поэтому не обычная ссылка). */
export async function downloadFile(path: string, fallbackName: string) {
  const res = await request<Response>(path, { raw: true });
  const cd = res.headers.get('content-disposition') ?? '';
  const name = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd)?.[1] ?? fallbackName;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = decodeURIComponent(name);
  a.click();
  URL.revokeObjectURL(url);
}

export interface FieldError {
  loc: string; // например "body.username" или "body.features.temperature_c"
  message: string;
  type: string;
}

/**
 * Ошибки полей из 422: details.fields = [{loc, message, type}] (api-contract §0).
 * Возвращает словарь «путь без body. → сообщение», удобный для форм:
 * {"username": "...", "features.temperature_c": "..."}.
 */
export function fieldErrors(e: unknown): Record<string, string> {
  if (!(e instanceof ApiError) || e.code !== 'validation_error') return {};
  const fields = (e.details?.fields ?? []) as FieldError[];
  const out: Record<string, string> = {};
  for (const f of fields) out[f.loc.replace(/^(body|query|path)\./, '')] = f.message;
  return out;
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return 'Неизвестная ошибка';
}
