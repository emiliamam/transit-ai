// Правдоподобные фиктивные данные в духе датасетов проекта. Только для разработки.
import type {
  AnalyticsSummary,
  ClustersResponse,
  KbDocument,
  ModelInfo,
  ModelResult,
  RecommendationOutput,
  Source,
} from '../api/types';

export const uuid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();

export const MODELS: ModelInfo[] = [
  {
    model_id: 'accident_severity',
    number: '01',
    title: 'Классификация категории Severity',
    version: '1.0.0',
    status: 'ready',
    algorithm: 'CatBoostClassifier',
    dataset: 'US Accidents (March 2023), Kaggle',
    metrics: {
      accuracy: 0.849,
      f1_macro: 0.537,
      per_class: {
        '1': { precision: 0.7, recall: 0.46, f1: 0.55 },
        '2': { precision: 0.88, recall: 0.95, f1: 0.91 },
        '3': { precision: 0.68, recall: 0.51, f1: 0.58 },
        '4': { precision: 0.44, recall: 0.05, f1: 0.09 },
      },
    },
    classes: [
      { id: '1', name: 'Минимальное влияние на движение' },
      { id: '2', name: 'Умеренное влияние на движение' },
      { id: '3', name: 'Значительное влияние на движение' },
      { id: '4', name: 'Сильное влияние на движение' },
    ],
    limitations: [
      'Класс 4 распознаётся плохо (recall 0.05)',
      'Предсказывает влияние на трафик, а не медицинскую тяжесть',
    ],
  },
  {
    model_id: 'message_classification',
    number: '02',
    title: 'Классификация текстовых сообщений',
    version: '1.0.0',
    status: 'ready',
    algorithm: 'TF-IDF + SGDClassifier',
    dataset: 'Tweets with Traffic-Related Labels, Mendeley Data',
    metrics: {
      accuracy: 0.977,
      f1_macro: 0.9712,
      per_class: {
        NT: { precision: 0.98, recall: 0.99, f1: 0.99 },
        TI: { precision: 0.97, recall: 0.98, f1: 0.98 },
        TCI: { precision: 0.96, recall: 0.94, f1: 0.95 },
      },
    },
    classes: [
      { id: 'NT', name: 'Не связано с дорогой' },
      { id: 'TI', name: 'Дорожный инцидент' },
      { id: 'TCI', name: 'Дорожная обстановка' },
    ],
    limitations: ['Обучена на английском: русский текст переводится через LLM'],
  },
  {
    model_id: 'car_damage',
    number: '03',
    title: 'Повреждения автомобиля по фото',
    version: '1.0.0',
    status: 'stub',
    algorithm: 'CNN (Keras)',
    dataset: 'DrBimmer/comprehensive-car-damage, Hugging Face',
    metrics: { accuracy: 0.5855, f1_macro: 0.57 },
    classes: [
      { id: 'F_Breakage', name: 'Повреждение передней части' },
      { id: 'F_Crushed', name: 'Деформация передней части' },
      { id: 'F_Normal', name: 'Передняя часть без повреждений' },
      { id: 'R_Breakage', name: 'Повреждение задней части' },
      { id: 'R_Crushed', name: 'Деформация задней части' },
      { id: 'R_Normal', name: 'Задняя часть без повреждений' },
    ],
    limitations: ['Не определяет тяжесть ДТП и стоимость ремонта'],
  },
  {
    model_id: 'accident_clustering',
    number: '04',
    title: 'Кластеризация исторических ДТП',
    version: '1.0.0',
    status: 'ready',
    algorithm: 'KMeans',
    dataset: 'US Accidents (March 2023), Kaggle',
    metrics: { silhouette: 0.41 },
    classes: [],
    limitations: ['Используется только в разделе «Аналитика»'],
  },
  {
    model_id: 'dispatch_recommendation',
    number: '05',
    title: 'Рекомендации диспетчеру',
    version: '1.0.0',
    status: 'stub',
    algorithm: 'kNN + ранжирование',
    dataset: 'US Accidents + экспертная разметка действий',
    metrics: { 'ndcg@5': 0.78 },
    classes: [],
    limitations: ['Разметка действий выполнена по экспертным правилам'],
  },
];

export const KB_DOCS: KbDocument[] = [
  {
    id: uuid(),
    title: 'Регламент действий диспетчера при ДТП',
    filename: 'reglament_dtp.pdf',
    chunks: 86,
    status: 'indexed',
    error: null,
    created_at: '2026-12-07T10:00:00Z',
  },
  {
    id: uuid(),
    title: 'Инструкция по организации объезда',
    filename: 'detour.docx',
    chunks: 24,
    status: 'indexed',
    error: null,
    created_at: '2026-12-07T10:05:00Z',
  },
  {
    id: uuid(),
    title: 'Порядок работы с опасными грузами',
    filename: 'hazmat.txt',
    chunks: 31,
    status: 'indexed',
    error: null,
    created_at: '2026-12-07T10:10:00Z',
  },
];

export function mockSources(query: string, k = 3): Source[] {
  const texts = [
    'При ДТП с пострадавшими диспетчер обязан незамедлительно передать вызов в службу 103 и сообщить точное место происшествия.',
    'Если проезжая часть перекрыта более чем на 30 минут, дорожная служба организует объезд и информирует водителей через табло.',
    'При утечке топлива или опасного груза зона оцепления составляет не менее 50 м, вызывается служба 101.',
    'В условиях гололёда диспетчер направляет запрос дорожной службе на обработку покрытия реагентами.',
  ];
  return texts.slice(0, k).map((text, i) => ({
    document_id: KB_DOCS[i % KB_DOCS.length].id,
    document_title: KB_DOCS[i % KB_DOCS.length].title,
    chunk_id: uuid(),
    text: query ? text : text,
    page: i === 0 ? 12 : null,
    score: +(0.86 - i * 0.07).toFixed(2),
  }));
}

const base = { model_version: '1.0.0', mock: true, warnings: [] as string[], reason: null };

export function severityResult(): ModelResult {
  return {
    ...base,
    model_id: 'accident_severity',
    status: 'ok',
    warnings: ['Неизвестны 9 из 35 признаков модели — прогноз менее надёжен'],
    latency_ms: 12,
    output: {
      severity: 3,
      severity_name: 'Значительное влияние на движение',
      probabilities: { '1': 0.02, '2': 0.41, '3': 0.52, '4': 0.05 },
      features_known: 26,
      features_total: 35,
      features_missing: ['Source', 'Pressure(in)', 'Amenity', 'Wind_Direction'],
    },
  };
}

export function messageClassResult(text: string): ModelResult {
  return {
    ...base,
    model_id: 'message_classification',
    status: 'ok',
    latency_ms: 4,
    output: {
      label: 'TI',
      label_name: 'Дорожный инцидент',
      probabilities: { NT: 0.03, TI: 0.91, TCI: 0.06 },
      translated_text: /[а-яё]/i.test(text) ? 'Two cars collided at the intersection, one injured.' : null,
    },
  };
}

export function carDamageResult(file_id: string): ModelResult {
  return {
    ...base,
    model_id: 'car_damage',
    status: 'ok',
    latency_ms: 180,
    output: {
      file_id,
      label: 'F_Crushed',
      label_name: 'Деформация передней части',
      zone: 'front',
      damage: 'crushed',
      probabilities: {
        F_Breakage: 0.1,
        F_Crushed: 0.7,
        F_Normal: 0.05,
        R_Breakage: 0.05,
        R_Crushed: 0.05,
        R_Normal: 0.05,
      },
    },
  };
}

export function recommendationResult(): ModelResult<RecommendationOutput> {
  return {
    ...base,
    model_id: 'dispatch_recommendation',
    status: 'ok',
    latency_ms: 25,
    output: {
      actions: [
        {
          action_id: 'call_emergency',
          title: 'Вызвать экстренные службы (103/101)',
          score: 0.92,
          reason: 'Пострадавшие в 87% похожих случаев',
        },
        {
          action_id: 'dispatch_police',
          title: 'Направить экипаж ДПС',
          score: 0.81,
          reason: 'Столкновение двух и более ТС',
        },
        {
          action_id: 'notify_road_service',
          title: 'Уведомить дорожную службу',
          score: 0.64,
          reason: 'Гололёд / осадки в 70% похожих случаев',
        },
        {
          action_id: 'inform_drivers',
          title: 'Информировать водителей',
          score: 0.47,
          reason: 'Severity ≥ 3',
        },
      ],
      similar_cases: [
        { case_id: 'A-123456', similarity: 0.88, summary: '2021-01-14, TX, Rain, Severity 3, перекрёсток' },
        { case_id: 'A-884120', similarity: 0.83, summary: '2022-02-03, OH, Light Freezing Rain, Severity 3' },
        { case_id: 'A-302914', similarity: 0.79, summary: '2020-12-21, MN, Snow, Severity 2, светофор' },
      ],
    },
  };
}

export function skipped(model_id: ModelResult['model_id'], reason: string): ModelResult {
  return { ...base, model_id, status: 'skipped', reason, output: null, latency_ms: 0 };
}

export const CLUSTERS: ClustersResponse = {
  model_version: '1.0.0',
  algorithm: 'KMeans',
  metrics: { silhouette: 0.41 },
  total_points: 154568,
  clusters: [
    {
      cluster_id: 0,
      name: 'Ночные ДТП на трассах в плохую погоду',
      size: 21000,
      share: 0.136,
      center: { latitude: 34.05, longitude: -118.24 },
      avg_severity: 2.4,
      profile: [
        { feature: 'Погода', value: 'Дождь', share: 0.62 },
        { feature: 'Время суток', value: 'Ночь', share: 0.71 },
      ],
    },
    {
      cluster_id: 1,
      name: 'Утренний час пик на перекрёстках',
      size: 54000,
      share: 0.349,
      center: { latitude: 40.71, longitude: -74.0 },
      avg_severity: 2.1,
      profile: [
        { feature: 'Час', value: '7–9', share: 0.58 },
        { feature: 'Светофор', value: 'Да', share: 0.44 },
      ],
    },
    {
      cluster_id: 2,
      name: 'Зимние ДТП на севере',
      size: 18000,
      share: 0.116,
      center: { latitude: 44.97, longitude: -93.26 },
      avg_severity: 2.6,
      profile: [
        { feature: 'Погода', value: 'Снег', share: 0.55 },
        { feature: 'Температура', value: '< 0 °C', share: 0.8 },
      ],
    },
    {
      cluster_id: 3,
      name: 'Дневные ДТП в ясную погоду',
      size: 61568,
      share: 0.399,
      center: { latitude: 29.76, longitude: -95.37 },
      avg_severity: 2.0,
      profile: [
        { feature: 'Погода', value: 'Ясно', share: 0.81 },
        { feature: 'Время суток', value: 'День', share: 0.9 },
      ],
    },
  ],
};

export function mockSummary(clusterId: number | null): AnalyticsSummary {
  const f = clusterId === null ? 1 : CLUSTERS.clusters[clusterId]?.share ?? 0.2;
  const r = (n: number) => Math.round(n * f);
  return {
    total: r(154568),
    by_severity: [
      { key: '1', count: r(1400) },
      { key: '2', count: r(120000) },
      { key: '3', count: r(28000) },
      { key: '4', count: r(5168) },
    ],
    by_hour: Array.from({ length: 24 }, (_, h) => ({
      key: String(h),
      count: r(2500 + 6000 * Math.exp(-((h - 8) ** 2) / 6) + 5000 * Math.exp(-((h - 17) ** 2) / 5)),
    })),
    by_weekday: [26000, 25500, 25800, 26200, 27100, 13000, 10968].map((c, i) => ({ key: String(i), count: r(c) })),
    by_weather: [
      { key: 'Ясно', count: r(70000) },
      { key: 'Облачно', count: r(45000) },
      { key: 'Дождь', count: r(22000) },
      { key: 'Снег', count: r(9000) },
      { key: 'Туман', count: r(4000) },
      { key: 'Гроза', count: r(4568) },
    ],
    by_state: [
      { key: 'CA', count: r(35000) },
      { key: 'FL', count: r(17000) },
      { key: 'TX', count: r(12000) },
      { key: 'NY', count: r(8000) },
      { key: 'PA', count: r(7000) },
      { key: 'MN', count: r(6000) },
    ],
  };
}
