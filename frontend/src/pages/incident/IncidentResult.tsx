import { Alert, Anchor, Badge, Button, Grid, Group, Paper, SimpleGrid, Stack, Table, Text, Title, Tooltip } from '@mantine/core';
import { IconMessageCircle, IconRefresh } from '@tabler/icons-react';
import { Link } from 'react-router-dom';
import type { AnalyzeIncidentResponse, FeatureKey, ModelResult } from '../../api/types';
import { FEATURE_LABELS, formatFeature } from '../../components/features';
import { SOURCE_LABELS } from '../../components/labels';
import { Markdown } from '../../components/Markdown';
import { ModelResultCard } from '../../components/ModelResultCard';
import { SourcesList } from '../../components/SourcesList';

function FeaturesTable({ r }: { r: AnalyzeIncidentResponse }) {
  const rows = (Object.keys(FEATURE_LABELS) as FeatureKey[]).filter((k) => r.features[k] != null);
  const used = new Set(Object.values(r.feature_sources));
  return (
    <Paper withBorder p="md">
      <Title order={5} mb={4}>
        Итоговые признаки
      </Title>
      <Group gap={6} mb="xs">
        <Text size="xs" c="dimmed">
          Откуда значение:
        </Text>
        {(Object.keys(SOURCE_LABELS) as (keyof typeof SOURCE_LABELS)[])
          .filter((s) => used.has(s))
          .map((s) => (
            <Tooltip key={s} label={SOURCE_LABELS[s].hint}>
              <Badge size="xs" variant="light" color={SOURCE_LABELS[s].color}>
                {SOURCE_LABELS[s].label}
              </Badge>
            </Tooltip>
          ))}
      </Group>
      {rows.length === 0 ? (
        <Text size="sm" c="dimmed">
          Признаки не известны
        </Text>
      ) : (
        <Table fz="sm" verticalSpacing={4}>
          <Table.Tbody>
            {rows.map((k) => {
              const s = r.feature_sources[k];
              return (
                <Table.Tr key={k}>
                  <Table.Td c="dimmed">{FEATURE_LABELS[k]}</Table.Td>
                  <Table.Td fw={500}>{formatFeature(k, r.features[k])}</Table.Td>
                  <Table.Td ta="right" style={{ whiteSpace: "nowrap", minWidth: 116 }}>
                    {s && (
                      <Badge size="xs" variant="light" color={SOURCE_LABELS[s].color}>
                        {SOURCE_LABELS[s].label}
                      </Badge>
                    )}
                  </Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      )}
      <Text size="xs" c="dimmed" mt="xs">
        Пустые признаки не показаны: backend не придумывает значения.
      </Text>
    </Paper>
  );
}

export function IncidentResult({ r }: { r: AnalyzeIncidentResponse }) {
  const res = r.results;
  const models: ModelResult[] = [res.message_classification, res.accident_severity, ...res.car_damage, res.dispatch_recommendation];
  const ok = models.filter((m) => m.status === 'ok').length;
  const anyMock = models.some((m) => m.mock) || r.llm.provider === 'mock';

  return (
    <Stack>
      <Group justify="space-between" align="flex-start">
        <div>
          <Group gap="xs">
            <Title order={2}>Результат анализа</Title>
            <Badge size="lg" variant="light">
              версия {r.version}
            </Badge>
            {anyMock && <Badge color="orange">тестовые данные</Badge>}
          </Group>
          <Text size="sm" c="dimmed">
            Отработало моделей: {ok} из {models.length} ·{' '}
            <Tooltip label={`Время ответа LLM: ${(r.llm.latency_ms / 1000).toFixed(1)} с`}>
              <span>
                LLM: {r.llm.provider === 'primary' ? 'основная' : r.llm.provider === 'fallback' ? 'запасная' : 'mock'} ({r.llm.model})
              </span>
            </Tooltip>
            {r.parent_incident_id && (
              <>
                {' · '}
                <Anchor component={Link} to={`/incident/${r.parent_incident_id}`} size="sm">
                  предыдущая версия
                </Anchor>
              </>
            )}
          </Text>
        </div>
        <Group gap="xs">
          <Button component={Link} to={`/chat/${r.chat_id}`} leftSection={<IconMessageCircle size={16} />}>
            Задать уточняющий вопрос
          </Button>
          <Button
            component={Link}
            to={`/incident?parent=${r.incident_id}`}
            variant="light"
            leftSection={<IconRefresh size={16} />}
          >
            Уточнить и повторить
          </Button>
        </Group>
      </Group>

      <Grid>
        <Grid.Col span={{ base: 12, lg: 7 }}>
          <Stack>
            <Paper withBorder p="md">
              <Markdown>{r.report}</Markdown>
            </Paper>
            <Title order={4}>Результаты моделей</Title>
            <SimpleGrid cols={{ base: 1, md: 2 }} spacing="sm">
              {models.map((m, i) => (
                <ModelResultCard key={i} r={m} />
              ))}
            </SimpleGrid>
            {res.car_damage.length === 0 && (
              <Text size="xs" c="dimmed">
                Модель 03 не запускалась: фото не приложены.
              </Text>
            )}
          </Stack>
        </Grid.Col>
        <Grid.Col span={{ base: 12, lg: 5 }}>
          <Stack>
            <FeaturesTable r={r} />
            <Paper withBorder p="md">
              <Title order={5} mb="xs">
                Регламенты из базы знаний
              </Title>
              <SourcesList sources={r.sources} />
            </Paper>
          </Stack>
        </Grid.Col>
      </Grid>
      {ok === 0 && <Alert color="yellow">Ни одна модель не отработала — уточните данные и повторите анализ.</Alert>}
    </Stack>
  );
}
