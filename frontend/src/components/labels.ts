import type { AgentName, FeatureSource, ModelId } from '../api/types';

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

export const SOURCE_LABELS: Record<FeatureSource, { label: string; color: string }> = {
  form: { label: 'форма', color: 'gray' },
  text: { label: 'из текста (LLM)', color: 'violet' },
  computed: { label: 'вычислено', color: 'cyan' },
  external: { label: 'Open-Meteo', color: 'teal' },
};

export const SEVERITY_COLORS: Record<number, string> = { 1: 'green', 2: 'yellow', 3: 'orange', 4: 'red' };
