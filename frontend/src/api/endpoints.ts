// Функции по разделам api-contract.md. Только транспорт, без логики UI.
import { downloadFile, request } from './client';
import type {
  AdminStats,
  AnalyticsPoint,
  AnalyticsSummary,
  AnalyzeIncidentRequest,
  AnalyzeIncidentResponse,
  Chat,
  ChatDetail,
  ClustersResponse,
  EvalRun,
  FilePurpose,
  FileRef,
  Health,
  IncidentShort,
  KbDocument,
  List,
  LlmProvider,
  LoginResponse,
  ModelId,
  ModelInfo,
  ModelResult,
  RequestLog,
  SendMessageRequest,
  SendMessageResponse,
  Source,
  User,
} from './types';

export const api = {
  // 1. Авторизация
  register: (b: { username: string; password: string; full_name?: string }) =>
    request<User>('/auth/register', { body: b }),
  login: (b: { username: string; password: string }) => request<LoginResponse>('/auth/login', { body: b }),
  me: () => request<User>('/auth/me'),

  // 2. Чаты
  listChats: (limit = 50, offset = 0) => request<List<Chat>>('/chats', { query: { limit, offset } }),
  createChat: (title?: string) => request<Chat>('/chats', { body: title ? { title } : {} }),
  getChat: (id: string) => request<ChatDetail>(`/chats/${id}`),
  renameChat: (id: string, title: string) => request<Chat>(`/chats/${id}`, { method: 'PATCH', body: { title } }),
  deleteChat: (id: string) => request<void>(`/chats/${id}`, { method: 'DELETE' }),
  clearChat: (id: string) => request<void>(`/chats/${id}/messages`, { method: 'DELETE' }),
  exportChat: (id: string) => downloadFile(`/chats/${id}/export`, `chat-${id}.md`),
  sendMessage: (id: string, b: SendMessageRequest) =>
    request<SendMessageResponse>(`/chats/${id}/messages`, { body: b as unknown as Record<string, unknown> }),
  feedback: (messageId: string, rating: 1 | -1) =>
    request<void>(`/messages/${messageId}/feedback`, { body: { rating } }),

  // 3. Инциденты
  analyzeIncident: (b: AnalyzeIncidentRequest) =>
    request<AnalyzeIncidentResponse>('/incidents/analyze', { body: b as unknown as Record<string, unknown> }),
  listIncidents: (limit = 50, offset = 0) =>
    request<List<IncidentShort>>('/incidents', { query: { limit, offset } }),
  getIncident: (id: string) => request<AnalyzeIncidentResponse>(`/incidents/${id}`),

  // 4. Модели
  listModels: () => request<List<ModelInfo>>('/models'),
  getModel: (id: ModelId) => request<ModelInfo>(`/models/${id}`),
  predict: (id: ModelId, body: Record<string, unknown>) => request<ModelResult>(`/models/${id}/predict`, { body }),

  // 5. Файлы
  uploadFile: (file: File, purpose: FilePurpose) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('purpose', purpose);
    return request<FileRef>('/files', { body: fd });
  },
  fileBlob: async (id: string) => (await request<Response>(`/files/${id}`, { raw: true })).blob(),

  // 6. База знаний
  listKb: () => request<List<KbDocument>>('/kb/documents'),
  uploadKb: (file: File, title?: string) => {
    const fd = new FormData();
    fd.append('file', file);
    if (title) fd.append('title', title);
    return request<KbDocument>('/kb/documents', { body: fd });
  },
  deleteKb: (id: string) => request<void>(`/kb/documents/${id}`, { method: 'DELETE' }),
  searchKb: (query: string, top_k = 5) => request<List<Source>>('/kb/search', { body: { query, top_k } }),

  // 7. Аналитика
  clusters: () => request<ClustersResponse>('/analytics/clusters'),
  points: (q: { cluster_id?: number | null; severity?: number | null; limit?: number }) =>
    request<List<AnalyticsPoint>>('/analytics/points', { query: q }),
  summary: (cluster_id?: number | null) =>
    request<AnalyticsSummary>('/analytics/summary', { query: { cluster_id } }),

  // 8. LLM
  llmProviders: () => request<List<LlmProvider>>('/llm/providers'),

  // 9. Админ
  logs: (q: { limit?: number; offset?: number; user_id?: string; status?: string }) =>
    request<List<RequestLog>>('/admin/logs', { query: q }),
  stats: () => request<AdminStats>('/admin/stats'),
  runEval: () => request<EvalRun>('/admin/eval/run', { method: 'POST', timeoutMs: 600_000 }),
  evalRuns: () => request<List<EvalRun>>('/admin/eval/runs'),

  // 10. Служебное
  health: () => request<Health>('/health'),
};
