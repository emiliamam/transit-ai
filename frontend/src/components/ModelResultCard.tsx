import { Alert, Badge, Group, List, Paper, Progress, Stack, Table, Text, Tooltip } from '@mantine/core';
import { IconAlertTriangle, IconFlask } from '@tabler/icons-react';
import type {
  CarDamageOutput,
  MessageClassOutput,
  ModelResult,
  RecommendationOutput,
  SeverityOutput,
} from '../api/types';
import { AuthImage } from './AuthImage';
import { MODEL_TITLES, SEVERITY_COLORS } from './labels';

function Probabilities({ probs, highlight, names }: { probs: Record<string, number>; highlight?: string; names?: Record<string, string> }) {
  const rows = Object.entries(probs).sort((a, b) => b[1] - a[1]);
  return (
    <Stack gap={4}>
      {rows.map(([k, p]) => (
        <Group key={k} gap="xs" wrap="nowrap">
          <Tooltip label={names?.[k] ?? k} disabled={!names?.[k]}>
            <Text size="xs" w={86} ff="monospace" fw={k === highlight ? 700 : 400} truncate>
              {k}
            </Text>
          </Tooltip>
          <Progress value={p * 100} flex={1} size="md" color={k === highlight ? 'indigo' : 'gray.4'} />
          <Text size="xs" w={38} ta="right">
            {(p * 100).toFixed(0)}%
          </Text>
        </Group>
      ))}
    </Stack>
  );
}

function SeverityBody({ o }: { o: SeverityOutput }) {
  return (
    <Stack gap="xs">
      <Group gap="xs">
        <Badge size="xl" color={SEVERITY_COLORS[o.severity]} variant="filled">
          Severity {o.severity}
        </Badge>
        <Text size="sm">{o.severity_name}</Text>
      </Group>
      <Probabilities probs={o.probabilities} highlight={String(o.severity)} />
      <Text size="xs" c="dimmed">
        Известно признаков: {o.features_known} из {o.features_total}
        {o.features_missing.length > 0 && <> · не хватает: {o.features_missing.slice(0, 6).join(', ')}{o.features_missing.length > 6 && '…'}</>}
      </Text>
    </Stack>
  );
}

function MessageClassBody({ o }: { o: MessageClassOutput }) {
  return (
    <Stack gap="xs">
      <Group gap="xs">
        <Badge size="lg" variant="filled">
          {o.label}
        </Badge>
        <Text size="sm">{o.label_name}</Text>
      </Group>
      <Probabilities probs={o.probabilities} highlight={o.label} />
      {o.translated_text && (
        <Text size="xs" c="dimmed">
          Перевод для модели: <i>{o.translated_text}</i>
        </Text>
      )}
    </Stack>
  );
}

function CarDamageBody({ o }: { o: CarDamageOutput }) {
  return (
    <Group align="flex-start" wrap="wrap" gap="sm">
      <AuthImage fileId={o.file_id} w={140} h={105} radius="sm" fit="cover" alt="Фото автомобиля" />
      <Stack gap="xs" flex={1} miw={200}>
        <Group gap="xs">
          <Badge color={o.damage === 'normal' ? 'teal' : 'orange'}>{o.label}</Badge>
          <Text size="sm">{o.label_name}</Text>
        </Group>
        <Probabilities probs={o.probabilities} highlight={o.label} />
      </Stack>
    </Group>
  );
}

function RecommendationBody({ o }: { o: RecommendationOutput }) {
  return (
    <Stack gap="sm">
      <Stack gap={6}>
        {o.actions.map((a, i) => (
          <Group key={a.action_id} wrap="nowrap" align="flex-start" gap="xs">
            <Badge circle variant="light">
              {i + 1}
            </Badge>
            <div style={{ flex: 1 }}>
              <Group justify="space-between" wrap="nowrap">
                <Text size="sm" fw={600}>
                  {a.title}
                </Text>
                <Text size="xs" c="dimmed">
                  {a.score.toFixed(2)}
                </Text>
              </Group>
              <Progress value={a.score * 100} size="xs" my={2} />
              <Text size="xs" c="dimmed">
                {a.reason}
              </Text>
            </div>
          </Group>
        ))}
      </Stack>
      {o.similar_cases.length > 0 && (
        <>
          <Text size="xs" fw={600} c="dimmed">
            Похожие исторические случаи
          </Text>
          <Table fz="xs" verticalSpacing={2}>
            <Table.Tbody>
              {o.similar_cases.map((c) => (
                <Table.Tr key={c.case_id}>
                  <Table.Td ff="monospace" style={{ whiteSpace: 'nowrap' }}>
                    {c.case_id}
                  </Table.Td>
                  <Table.Td>{c.summary}</Table.Td>
                  <Table.Td ta="right">{c.similarity.toFixed(2)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </>
      )}
    </Stack>
  );
}

const STATUS = {
  ok: { color: 'teal', label: 'готово' },
  skipped: { color: 'gray', label: 'пропущена' },
  error: { color: 'red', label: 'ошибка' },
} as const;

export function ModelResultCard({ r }: { r: ModelResult }) {
  const st = STATUS[r.status];
  let body = null;
  if (r.status === 'ok' && r.output) {
    switch (r.model_id) {
      case 'accident_severity':
        body = <SeverityBody o={r.output as SeverityOutput} />;
        break;
      case 'message_classification':
        body = <MessageClassBody o={r.output as MessageClassOutput} />;
        break;
      case 'car_damage':
        body = <CarDamageBody o={r.output as CarDamageOutput} />;
        break;
      case 'dispatch_recommendation':
        body = <RecommendationBody o={r.output as RecommendationOutput} />;
        break;
      default:
        body = <Text size="xs" ff="monospace">{JSON.stringify(r.output)}</Text>;
    }
  }

  return (
    <Paper withBorder p="sm" radius="md" style={r.mock ? { borderColor: 'var(--mantine-color-orange-5)' } : undefined}>
      <Group justify="space-between" mb={r.status === 'ok' ? 'xs' : 0}>
        <Group gap="xs">
          <Text fw={700} size="sm">
            {MODEL_TITLES[r.model_id] ?? r.model_id}
          </Text>
          <Text size="xs" c="dimmed">
            v{r.model_version}
          </Text>
        </Group>
        <Group gap={6}>
          {r.mock && (
            <Badge color="orange" variant="filled" leftSection={<IconFlask size={12} />}>
              ТЕСТОВЫЕ ДАННЫЕ
            </Badge>
          )}
          <Badge color={st.color} variant="light">
            {st.label}
          </Badge>
          {r.status === 'ok' && (
            <Text size="xs" c="dimmed">
              {r.latency_ms} мс
            </Text>
          )}
        </Group>
      </Group>
      {r.status !== 'ok' && r.reason && (
        <Text size="sm" c={r.status === 'error' ? 'red' : 'dimmed'} mt={4}>
          {r.reason}
        </Text>
      )}
      {body}
      {r.warnings.length > 0 && (
        <Alert color="yellow" variant="light" p="xs" mt="xs" icon={<IconAlertTriangle size={16} />}>
          <List size="xs">
            {r.warnings.map((w) => (
              <List.Item key={w}>{w}</List.Item>
            ))}
          </List>
        </Alert>
      )}
    </Paper>
  );
}
