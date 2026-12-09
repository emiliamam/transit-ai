// Поля IncidentFeatures: подписи, диапазоны и проверки по api-contract §3.
import type { FeatureKey, IncidentFeatures, Weather } from '../api/types';

export const WEATHER_LABELS: Record<Weather, string> = {
  clear: 'Ясно',
  cloudy: 'Облачно',
  rain: 'Дождь',
  heavy_rain: 'Ливень',
  snow: 'Снег',
  fog: 'Туман',
  thunderstorm: 'Гроза',
  ice: 'Гололёд',
};

export interface NumField {
  key: FeatureKey;
  label: string;
  min: number;
  max: number;
  int?: boolean;
  suffix?: string;
}
export const NUM: Record<string, NumField> = {
  latitude: { key: 'latitude', label: 'Широта', min: -90, max: 90 },
  longitude: { key: 'longitude', label: 'Долгота', min: -180, max: 180 },
  temperature_c: { key: 'temperature_c', label: 'Температура', min: -60, max: 60, suffix: ' °C' },
  humidity_pct: { key: 'humidity_pct', label: 'Влажность', min: 0, max: 100, suffix: ' %' },
  visibility_km: { key: 'visibility_km', label: 'Видимость', min: 0, max: 50, suffix: ' км' },
  wind_speed_kmh: { key: 'wind_speed_kmh', label: 'Скорость ветра', min: 0, max: 200, suffix: ' км/ч' },
  precipitation_mm: { key: 'precipitation_mm', label: 'Осадки', min: 0, max: 300, suffix: ' мм' },
  vehicles_involved: { key: 'vehicles_involved', label: 'Число ТС', min: 0, max: 100, int: true },
};

export const BOOL_ROAD: [FeatureKey, string][] = [
  ['junction', 'Перекрёсток / развязка'],
  ['traffic_signal', 'Светофор'],
  ['crossing', 'Пешеходный переход'],
  ['stop_sign', 'Знак STOP'],
  ['roundabout', 'Круговое движение'],
  ['railway', 'Ж/д переезд'],
];
export const BOOL_CONSEQ: [FeatureKey, string][] = [
  ['injuries', 'Есть пострадавшие'],
  ['road_blocked', 'Дорога перекрыта'],
  ['hazmat', 'Опасный груз / утечка топлива'],
];

// ---- время: datetime-local ↔ ISO со смещением (+03:00), как требует контракт ----
function offsetStr(d: Date) {
  const m = -d.getTimezoneOffset();
  const s = m >= 0 ? '+' : '-';
  const a = Math.abs(m);
  return `${s}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}
export function localInputToIso(v: string): string | null {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  return `${v.length === 16 ? v + ':00' : v}${offsetStr(d)}`;
}
export function isoToLocalInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Убрать null/пустые поля перед отправкой (неизвестные поля дают 422 — их тут нет). */
export function compactFeatures(f: IncidentFeatures): IncidentFeatures {
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v !== null && v !== undefined && v !== '')) as IncidentFeatures;
}

/** Проверки на клиенте, повторяющие контракт. Ключи — имена полей. */
export function validateFeatures(f: IncidentFeatures): Record<string, string> {
  const e: Record<string, string> = {};
  for (const n of Object.values(NUM)) {
    const v = f[n.key] as number | null | undefined;
    if (v != null && (v < n.min || v > n.max)) e[n.key] = `Допустимо ${n.min}…${n.max}`;
  }
  if ((f.latitude == null) !== (f.longitude == null)) {
    e[f.latitude == null ? 'latitude' : 'longitude'] = 'Широта и долгота указываются вместе';
  }
  if (f.state && !/^[A-Z]{2}$/.test(f.state)) e.state = 'Две латинские буквы, например CA';
  if (f.occurred_at && new Date(f.occurred_at).getTime() > Date.now() + 3600_000) e.occurred_at = 'Не позже чем через 1 ч';
  return e;
}


/**
 * Предзаполнение формы повторного анализа из GET /incidents/{id} (api-contract §3).
 * Берём то, что ввёл диспетчер (form) или извлекла LLM (text) — он может это проверить.
 * Вычисленное (computed) и внешнее (external) не переносим: backend посчитает заново
 * по уточнённым данным, иначе устаревшая погода «залипнет» как введённая вручную.
 */
export function prefillFeatures(
  features: IncidentFeatures,
  sources: Partial<Record<FeatureKey, string>>,
): IncidentFeatures {
  const out: IncidentFeatures = {};
  for (const [k, v] of Object.entries(features) as [FeatureKey, unknown][]) {
    const s = sources[k];
    if (v != null && (s === 'form' || s === 'text')) (out as Record<string, unknown>)[k] = v;
  }
  return out;
}

export const FEATURE_LABELS: Record<FeatureKey, string> = {
  occurred_at: 'Дата и время',
  latitude: 'Широта',
  longitude: 'Долгота',
  state: 'Штат',
  weather: 'Погода',
  is_daylight: 'Светлое время суток',
  ...(Object.fromEntries(Object.values(NUM).map((n) => [n.key, n.label])) as Record<string, string>),
  ...(Object.fromEntries([...BOOL_ROAD, ...BOOL_CONSEQ]) as Record<string, string>),
} as Record<FeatureKey, string>;

/** Значение признака для показа человеку. */
export function formatFeature(k: FeatureKey, v: unknown): string {
  if (v == null) return '—';
  if (typeof v === 'boolean') return v ? 'да' : 'нет';
  if (k === 'weather') return WEATHER_LABELS[v as Weather] ?? String(v);
  if (k === 'occurred_at') {
    const d = new Date(String(v));
    return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
  }
  const n = Object.values(NUM).find((x) => x.key === k);
  return `${v}${n?.suffix ?? ''}`;
}
