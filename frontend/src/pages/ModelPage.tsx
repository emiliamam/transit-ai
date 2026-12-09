import {
  Alert,
  Anchor,
  Badge,
  Breadcrumbs,
  Button,
  Grid,
  Group,
  List,
  MultiSelect,
  NumberInput,
  Paper,
  Select,
  SimpleGrid,
  Skeleton,
  Stack,
  Table,
  Text,
  Textarea,
  Title,
} from '@mantine/core';
import { Dropzone } from '@mantine/dropzone';
import { notifications } from '@mantine/notifications';
import { IconPhoto, IconPlayerPlay } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { errorMessage, fieldErrors } from '../api/client';
import { api } from '../api/endpoints';
import { FILE_RULES, checkFile } from '../api/files';
import type { FileRef, IncidentFeatures, ModelId, ModelInfo } from '../api/types';
import { AuthImage } from '../components/AuthImage';
import { compactFeatures, validateFeatures } from '../components/features';
import { IncidentFeaturesForm } from '../components/IncidentFeaturesForm';
import { ModelResultCard } from '../components/ModelResultCard';
import { METRIC_LABELS, MODEL_STATUS, scalarMetrics } from '../components/labels';

const EXAMPLE_TEXTS = [
  'Accident on I-95 northbound near exit 12, two lanes blocked',
  'На перекрёстке Ленина и Мира столкнулись две машины, есть пострадавший',
  'Heavy traffic on Main St due to road works, expect delays',
  'Happy birthday to my best friend!',
];

const DEMO_FEATURES: IncidentFeatures = {
  state: 'TX',
  weather: 'rain',
  temperature_c: 4,
  visibility_km: 3,
  junction: true,
  traffic_signal: true,
  vehicles_involved: 2,
  injuries: true,
};

type PerClass = Record<string, { precision?: number; recall?: number; f1?: number }>;

function MetricsBlock({ m }: { m: ModelInfo }) {
  const perClass = m.metrics.per_class as PerClass | undefined;
  const className = (id: string) => m.classes.find((c) => c.id === id)?.name;
  return (
    <Stack gap="sm">
      <Group gap="xl">
        {scalarMetrics(m.metrics).map(([k, v]) => (
          <div key={k}>
            <Text size="xl" fw={700}>
              {v.toFixed(3)}
            </Text>
            <Text size="xs" c="dimmed">
              {METRIC_LABELS[k] ?? k}
            </Text>
          </div>
        ))}
      </Group>
      {perClass && (
        <Table fz="sm" withTableBorder striped>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Класс</Table.Th>
              <Table.Th ta="right">Precision</Table.Th>
              <Table.Th ta="right">Recall</Table.Th>
              <Table.Th ta="right">F1</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {Object.entries(perClass).map(([id, r]) => (
              <Table.Tr key={id}>
                <Table.Td>
                  <b>{id}</b> {className(id) && <Text span size="xs" c="dimmed">{className(id)}</Text>}
                </Table.Td>
                <Table.Td ta="right">{r.precision?.toFixed(2) ?? '—'}</Table.Td>
                <Table.Td ta="right" c={r.recall != null && r.recall < 0.3 ? 'red' : undefined}>
                  {r.recall?.toFixed(2) ?? '—'}
                </Table.Td>
                <Table.Td ta="right">{r.f1?.toFixed(2) ?? '—'}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </Stack>
  );
}

/** Форма прямого запуска: тело запроса зависит от модели (api-contract §4). */
function PredictPanel({ id }: { id: ModelId }) {
  const [text, setText] = useState('');
  const [features, setFeatures] = useState<IncidentFeatures>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [image, setImage] = useState<FileRef | null>(null);
  const [severity, setSeverity] = useState<string | null>(null);
  const [msgClass, setMsgClass] = useState<string | null>(null);
  const [damage, setDamage] = useState<string[]>([]);
  const [topK, setTopK] = useState<number>(5);

  const upload = useMutation({
    mutationFn: (f: File) => api.uploadFile(f, 'image'),
    onSuccess: setImage,
  });

  const run = useMutation({
    mutationFn: () => {
      switch (id) {
        case 'message_classification':
          return api.predict(id, { text });
        case 'car_damage':
          return api.predict(id, { file_id: image!.id });
        case 'accident_severity':
          return api.predict(id, { features: compactFeatures(features) });
        default:
          return api.predict(id, {
            features: compactFeatures(features),
            severity: severity ? Number(severity) : null,
            message_class: msgClass,
            damage,
            top_k: topK,
          });
      }
    },
    onError: (e) => {
      // loc "features.temperature_c" → поле формы "temperature_c"
      const fe = Object.fromEntries(Object.entries(fieldErrors(e)).map(([k, v]) => [k.replace(/^features\./, ''), v]));
      setErrors(fe);
    },
  });

  const submit = () => {
    if (id === 'accident_severity' || id === 'dispatch_recommendation') {
      const e = validateFeatures(features);
      setErrors(e);
      if (Object.keys(e).length) return;
    }
    run.mutate();
  };

  const canRun =
    id === 'message_classification' ? text.trim().length > 0 : id === 'car_damage' ? !!image : true;

  let form = null;
  if (id === 'message_classification') {
    form = (
      <Stack gap="xs">
        <Textarea
          label="Текст сообщения"
          description="Не на английском — backend переведёт его через LLM, перевод появится в результате"
          autosize
          minRows={3}
          value={text}
          onChange={(e) => setText(e.currentTarget.value)}
          error={errors.text}
        />
        <Group gap={6}>
          {EXAMPLE_TEXTS.map((t) => (
            <Badge key={t} variant="outline" style={{ cursor: 'pointer', textTransform: 'none' }} onClick={() => setText(t)}>
              {t.slice(0, 40)}…
            </Badge>
          ))}
        </Group>
      </Stack>
    );
  } else if (id === 'car_damage') {
    form = (
      <Stack gap="xs">
        <Dropzone
          onReject={() => notifications.show({ color: 'red', message: 'Нужно фото JPG или PNG до 10 МБ' })}
          onDrop={(f) => {
            const problem = checkFile(f[0], 'image');
            if (problem) notifications.show({ color: 'red', message: problem });
            else upload.mutate(f[0]);
          }}
          accept={['image/jpeg', 'image/png']}
          maxSize={FILE_RULES.image.maxMb * 1024 * 1024}
          multiple={false}
          loading={upload.isPending}
        >
          <Group justify="center" mih={90} style={{ pointerEvents: 'none' }}>
            <IconPhoto size={36} stroke={1.5} />
            <div>
              <Text>Перетащите фото автомобиля или нажмите</Text>
              <Text size="xs" c="dimmed">
                JPG или PNG до {FILE_RULES.image.maxMb} МБ
              </Text>
            </div>
          </Group>
        </Dropzone>
        {upload.isError && <Alert color="red">{errorMessage(upload.error)}</Alert>}
        {image && <AuthImage fileId={image.id} h={180} w="auto" fit="contain" radius="sm" alt={image.filename} />}
      </Stack>
    );
  } else {
    form = (
      <Stack gap="xs">
        <Group justify="space-between">
          <Text size="sm" c="dimmed">
            Заполните известные признаки, остальные оставьте пустыми — модель их не выдумывает.
          </Text>
          <Button variant="subtle" size="xs" onClick={() => setFeatures(DEMO_FEATURES)}>
            Пример
          </Button>
        </Group>
        <IncidentFeaturesForm value={features} onChange={setFeatures} errors={errors} />
        {id === 'dispatch_recommendation' && (
          <SimpleGrid cols={{ base: 1, sm: 4 }} spacing="xs">
            <Select
              label="Severity (модель 01)"
              data={['1', '2', '3', '4']}
              value={severity}
              onChange={setSeverity}
              clearable
              placeholder="неизвестно"
              size="xs"
            />
            <Select
              label="Тип сообщения (02)"
              data={['NT', 'TI', 'TCI']}
              value={msgClass}
              onChange={setMsgClass}
              clearable
              placeholder="неизвестно"
              size="xs"
            />
            <MultiSelect
              label="Повреждения (03)"
              data={['F_Breakage', 'F_Crushed', 'F_Normal', 'R_Breakage', 'R_Crushed', 'R_Normal']}
              value={damage}
              onChange={setDamage}
              size="xs"
            />
            <NumberInput label="Сколько действий" min={1} max={10} value={topK} onChange={(v) => setTopK(Number(v) || 5)} size="xs" />
          </SimpleGrid>
        )}
      </Stack>
    );
  }

  return (
    <Stack>
      {form}
      <Group>
        <Button leftSection={<IconPlayerPlay size={16} />} onClick={submit} loading={run.isPending} disabled={!canRun}>
          Запустить прогноз
        </Button>
      </Group>
      {run.isError && !Object.keys(errors).length && <Alert color="red">{errorMessage(run.error)}</Alert>}
      {run.data && <ModelResultCard r={run.data} />}
    </Stack>
  );
}

export function ModelPage() {
  const { modelId } = useParams() as { modelId: ModelId };
  const { data: m, isLoading, error } = useQuery({ queryKey: ['model', modelId], queryFn: () => api.getModel(modelId) });

  if (isLoading) return <Skeleton h={300} />;
  if (error || !m) return <Alert color="red">{errorMessage(error)}</Alert>;

  return (
    <Stack>
      <Breadcrumbs>
        <Anchor component={Link} to="/models">
          ML-модели
        </Anchor>
        <Text>{m.number}</Text>
      </Breadcrumbs>
      <Group justify="space-between">
        <div>
          <Title order={2}>
            {m.number} · {m.title}
          </Title>
          <Text c="dimmed" size="sm">
            {m.algorithm} · v{m.version} · {m.dataset}
          </Text>
        </div>
        <Badge size="lg" color={MODEL_STATUS[m.status].color}>
          {MODEL_STATUS[m.status].label}
        </Badge>
      </Group>
      {m.status === 'stub' && (
        <Alert color="orange">Модель ещё не подключена: прогноз вернёт фиктивный результат с пометкой «ТЕСТОВЫЕ ДАННЫЕ».</Alert>
      )}

      <Grid>
        <Grid.Col span={{ base: 12, md: 5 }}>
          <Stack>
            <Paper withBorder p="md">
              <Title order={5} mb="xs">
                Метрики на тестовой выборке
              </Title>
              <MetricsBlock m={m} />
            </Paper>
            {m.classes.length > 0 && (
              <Paper withBorder p="md">
                <Title order={5} mb="xs">
                  Классы
                </Title>
                <Table fz="sm">
                  <Table.Tbody>
                    {m.classes.map((c) => (
                      <Table.Tr key={c.id}>
                        <Table.Td ff="monospace" w={110}>
                          {c.id}
                        </Table.Td>
                        <Table.Td>{c.name}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Paper>
            )}
            {m.limitations.length > 0 && (
              <Alert color="yellow" title="Ограничения">
                <List size="sm">
                  {m.limitations.map((l) => (
                    <List.Item key={l}>{l}</List.Item>
                  ))}
                </List>
              </Alert>
            )}
          </Stack>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 7 }}>
          <Paper withBorder p="md">
            <Title order={5} mb="sm">
              Прямой запуск
            </Title>
            {m.model_id === 'accident_clustering' ? (
              <Text size="sm">
                Онлайн-прогноз у модели кластеризации не предусмотрен. Результаты — в разделе{' '}
                <Anchor component={Link} to="/analytics">
                  «Аналитика»
                </Anchor>
                .
              </Text>
            ) : (
              <PredictPanel key={m.model_id} id={m.model_id} />
            )}
          </Paper>
        </Grid.Col>
      </Grid>
    </Stack>
  );
}
