// Типы строго по api-contract.md v0.2. Любое расхождение с контрактом — баг.

export type Role = 'dispatcher' | 'admin';
export type LlmChoice = 'auto' | 'primary' | 'fallback';
export type LlmProviderId = 'primary' | 'fallback' | 'mock';

export interface ApiErrorBody {
  error: { code: string; message: string; details: Record<string, unknown> };
}

export interface List<T> {
  items: T[];
  total: number;
}

// 1. Авторизация
export interface User {
  id: string;
  username: string;
  full_name: string | null;
  role: Role;
  created_at: string;
}
export interface LoginResponse {
  access_token: string;
  token_type: 'bearer';
  expires_in: number;
  user: User;
}

// 2. Чаты
export type ChatMode = 'chat' | 'incident';
export interface Chat {
  id: string;
  title: string;
  mode: ChatMode;
  incident_id: string | null;
  created_at: string;
  updated_at: string;
  message_count: number;
}
export interface ChatDetail extends Chat {
  messages: Message[];
}

export type AgentName = 'router' | 'knowledge_agent' | 'ml_agent' | 'data_agent' | 'final';
export interface TraceStep {
  agent: AgentName;
  tool: string | null;
  status: 'ok' | 'error' | 'skipped';
  duration_ms: number;
  summary: string;
}
export interface LlmInfo {
  provider: LlmProviderId;
  model: string;
  latency_ms: number;
}
export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  attachments: FileRef[];
  created_at: string;
  ml_results: ModelResult[] | null;
  sources: Source[] | null;
  trace: TraceStep[] | null;
  llm: LlmInfo | null;
  feedback: 1 | -1 | null;
}
export interface SendMessageRequest {
  content: string;
  attachments?: string[];
  llm?: LlmChoice;
}
export interface SendMessageResponse {
  user_message: Message;
  assistant_message: Message;
}

// 3. Инциденты
export const WEATHER_VALUES = [
  'clear',
  'cloudy',
  'rain',
  'heavy_rain',
  'snow',
  'fog',
  'thunderstorm',
  'ice',
] as const;
export type Weather = (typeof WEATHER_VALUES)[number];

export interface IncidentFeatures {
  occurred_at?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  state?: string | null;
  weather?: Weather | null;
  temperature_c?: number | null;
  humidity_pct?: number | null;
  visibility_km?: number | null;
  wind_speed_kmh?: number | null;
  precipitation_mm?: number | null;
  is_daylight?: boolean | null;
  junction?: boolean | null;
  traffic_signal?: boolean | null;
  crossing?: boolean | null;
  stop_sign?: boolean | null;
  roundabout?: boolean | null;
  railway?: boolean | null;
  vehicles_involved?: number | null;
  injuries?: boolean | null;
  road_blocked?: boolean | null;
  hazmat?: boolean | null;
}
export type FeatureKey = keyof IncidentFeatures;
export type FeatureSource = 'form' | 'text' | 'computed' | 'external';

export interface AnalyzeIncidentRequest {
  description?: string;
  features?: IncidentFeatures;
  image_file_ids?: string[];
  extract_features?: boolean;
  enrich_weather?: boolean;
  parent_incident_id?: string | null;
  llm?: LlmChoice;
}
export interface AnalyzeIncidentResponse {
  incident_id: string;
  version: number;
  parent_incident_id: string | null;
  chat_id: string;
  features: IncidentFeatures;
  feature_sources: Partial<Record<FeatureKey, FeatureSource>>;
  results: {
    message_classification: ModelResult;
    accident_severity: ModelResult;
    car_damage: ModelResult[];
    dispatch_recommendation: ModelResult;
  };
  sources: Source[];
  report: string;
  llm: LlmInfo;
}
export interface IncidentShort {
  id: string;
  chat_id: string;
  version: number;
  parent_incident_id: string | null;
  created_at: string;
  description: string;
  severity: number | null;
  message_class: string | null;
}

// 4. ML-модели
export type ModelId =
  | 'accident_severity'
  | 'message_classification'
  | 'car_damage'
  | 'accident_clustering'
  | 'dispatch_recommendation';

export interface ModelInfo {
  model_id: ModelId;
  number: string;
  title: string;
  version: string;
  status: 'ready' | 'stub' | 'error';
  algorithm: string;
  dataset: string;
  metrics: Record<string, number | Record<string, unknown>>;
  classes: { id: string; name: string }[];
  limitations: string[];
}

export interface SeverityOutput {
  severity: number;
  severity_name: string;
  probabilities: Record<string, number>;
  features_known: number;
  features_total: number;
  features_missing: string[];
}
export interface MessageClassOutput {
  label: 'NT' | 'TI' | 'TCI';
  label_name: string;
  probabilities: Record<string, number>;
  translated_text: string | null;
}
export interface CarDamageOutput {
  file_id: string;
  label: string;
  label_name: string;
  zone: 'front' | 'rear';
  damage: 'breakage' | 'crushed' | 'normal';
  probabilities: Record<string, number>;
}
export interface RecommendationOutput {
  actions: { action_id: string; title: string; score: number; reason: string }[];
  similar_cases: { case_id: string; similarity: number; summary: string }[];
}
export type ModelOutput = SeverityOutput | MessageClassOutput | CarDamageOutput | RecommendationOutput;

export interface ModelResult<O = ModelOutput> {
  model_id: ModelId;
  model_version: string;
  status: 'ok' | 'skipped' | 'error';
  reason: string | null;
  mock: boolean;
  output: O | null;
  warnings: string[];
  latency_ms: number;
}

// 5. Файлы
export type FilePurpose = 'image' | 'table' | 'document';
export interface FileRef {
  id: string;
  filename: string;
  content_type: string;
  size: number;
  purpose: FilePurpose;
  created_at: string;
}

// 6. База знаний
export interface KbDocument {
  id: string;
  title: string;
  filename: string;
  chunks: number;
  status: 'indexed' | 'failed';
  error: string | null;
  created_at: string;
}
export interface Source {
  document_id: string;
  document_title: string;
  chunk_id: string;
  text: string;
  page: number | null;
  score: number;
}

// 7. Аналитика
export interface Cluster {
  cluster_id: number;
  name: string;
  size: number;
  share: number;
  center: { latitude: number; longitude: number } | null;
  avg_severity: number;
  profile: { feature: string; value: string; share: number }[];
}
export interface ClustersResponse {
  model_version: string;
  algorithm: string;
  metrics: Record<string, number>;
  total_points: number;
  clusters: Cluster[];
}
export interface AnalyticsPoint {
  latitude: number;
  longitude: number;
  cluster_id: number;
  severity: number;
  occurred_at: string;
}
export interface CountRow {
  key: string;
  count: number;
}
export interface AnalyticsSummary {
  total: number;
  by_severity: CountRow[];
  by_hour: CountRow[];
  by_weekday: CountRow[];
  by_weather: CountRow[];
  by_state: CountRow[];
}

// 8. LLM
export interface LlmProvider {
  id: 'primary' | 'fallback';
  model: string;
  available: boolean;
}

// 9. Админ
export interface RequestLog {
  id: string;
  created_at: string;
  user: string;
  endpoint: string;
  chat_id: string | null;
  query: string;
  status: 'ok' | 'error';
  error: string | null;
  llm_provider: LlmProviderId | null;
  tools: string[];
  latency_ms: number;
}
export interface AdminStats {
  requests: number;
  errors: number;
  avg_latency_ms: number;
  llm_fallback_count: number;
  feedback: { up: number; down: number };
}
export interface EvalResult {
  scenario_id: string;
  question: string;
  expected_tools: string[];
  actual_tools: string[];
  tools_ok: boolean;
  keywords_ok: boolean;
  passed: boolean;
  answer_preview: string;
  latency_ms: number;
}
export interface EvalRun {
  id: string;
  created_at: string;
  total: number;
  passed: number;
  results: EvalResult[];
}

// 10. Служебное
export interface Health {
  status: string;
  version: string;
  mock: { llm: boolean; ml: boolean };
  models: Partial<Record<ModelId, string>>;
  llm: { primary: boolean; fallback: boolean };
  kb: { documents: number; chunks: number };
}
