import type { AgentName, FeatureSource, ModelId, ModelInfo } from '../api/types';

export const MODEL_TITLES: Record<ModelId, string> = {
  accident_severity: '01 · Severity ДТП',
  message_classification: '02 · Тип сообщения',
  car_damage: '03 · Повреждения по фото',
  accident_clustering: '04 · Кластеры ДТП',
  dispatch_recommendation: '05 · Рекомендации',
};

export const AGENT_TITLES: Record<AgentName, string> = {
  router: 'Маршрутизатор',
  knowledge_agent: 'Агент базы знаний',
  ml_agent: 'ML-агент',
  data_agent: 'Агент данных',
  final: 'Итоговый ответ',
};

export const SOURCE_LABELS: Record<FeatureSource, { label: string; color: string; hint: string }> = {
  form: { label: 'форма', color: 'gray', hint: 'Введено диспетчером в форме' },
  text: { label: 'из текста', color: 'violet', hint: 'Извлечено LLM из описания' },
  computed: { label: 'расчёт', color: 'cyan', hint: 'Вычислено backend (время запроса, светлое время суток)' },
  external: { label: 'Open-Meteo', color: 'teal', hint: 'Погода из интернета по координатам и времени' },
};

export const SEVERITY_COLORS: Record<number, string> = { 1: 'green', 2: 'yellow', 3: 'orange', 4: 'red' };

export const MODEL_STATUS: Record<ModelInfo['status'], { color: string; label: string }> = {
  ready: { color: 'teal', label: 'готова' },
  stub: { color: 'orange', label: 'заглушка' },
  error: { color: 'red', label: 'ошибка' },
};

export const METRIC_LABELS: Record<string, string> = {
  accuracy: 'Accuracy',
  f1_macro: 'Macro-F1',
  f1_weighted: 'Weighted-F1',
  silhouette: 'Silhouette',
  'ndcg@5': 'NDCG@5',
};

/** Только числовые метрики верхнего уровня (per_class и т.п. показываются отдельно). */
export const scalarMetrics = (m: ModelInfo['metrics']) =>
  Object.entries(m).filter((e): e is [string, number] => typeof e[1] === 'number');
