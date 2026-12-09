import {
  Accordion,
  Alert,
  Badge,
  Button,
  Group,
  Pagination,
  Paper,
  SegmentedControl,
  SimpleGrid,
  Skeleton,
  Stack,
  Table,
  Text,
  Title,
  Tooltip,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconCheck, IconPlayerPlay, IconX } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useState } from 'react';
import { errorMessage } from '../api/client';
import { api } from '../api/endpoints';
import type { EvalRun } from '../api/types';

const PAGE = 20;

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Paper withBorder p="md">
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Text fz={26} fw={700} lh={1.2}>
        {value}
      </Text>
      {hint && (
        <Text size="xs" c="dimmed">
          {hint}
        </Text>
      )}
    </Paper>
  );
}

function StatsBlock() {
  const { data, isLoading, error } = useQuery({ queryKey: ['admin-stats'], queryFn: api.stats, refetchInterval: 30_000 });
  if (error) return <Alert color="red">{errorMessage(error)}</Alert>;
  if (isLoading || !data) return <Skeleton h={90} />;
  const fb = data.feedback.up + data.feedback.down;
  return (
    <SimpleGrid cols={{ base: 2, md: 5 }}>
      <Stat label="Запросов" value={data.requests.toLocaleString('ru-RU')} />
      <Stat
        label="Ошибок"
        value={data.errors.toLocaleString('ru-RU')}
        hint={data.requests ? `${((data.errors / data.requests) * 100).toFixed(1)}% запросов` : undefined}
      />
      <Stat label="Среднее время ответа" value={`${(data.avg_latency_ms / 1000).toFixed(1)} с`} />
      <Stat label="Ответов запасной LLM" value={String(data.llm_fallback_count)} />
      <Stat
        label="Оценки ответов"
        value={`👍 ${data.feedback.up} · 👎 ${data.feedback.down}`}
        hint={fb ? `${((data.feedback.up / fb) * 100).toFixed(0)}% положительных` : 'оценок пока нет'}
      />
    </SimpleGrid>
  );
}

function LogsBlock() {
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-logs', status, page],
    queryFn: () => api.logs({ limit: PAGE, offset: (page - 1) * PAGE, status: status === 'all' ? undefined : status }),
  });

  return (
    <Paper withBorder p="md">
      <Group justify="space-between" mb="xs">
        <Title order={5}>Журнал запросов</Title>
        <SegmentedControl
          size="xs"
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          data={[
            { value: 'all', label: 'Все' },
            { value: 'ok', label: 'Успешные' },
            { value: 'error', label: 'Ошибки' },
          ]}
        />
      </Group>
      {error && <Alert color="red">{errorMessage(error)}</Alert>}
      {isLoading && <Skeleton h={160} />}
      {data?.items.length === 0 && <Text c="dimmed">Записей нет</Text>}
      {!!data?.items.length && (
        <Table.ScrollContainer minWidth={900}>
          <Table fz="xs" striped highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Время</Table.Th>
                <Table.Th>Пользователь</Table.Th>
                <Table.Th>Эндпоинт</Table.Th>
                <Table.Th>Запрос</Table.Th>
                <Table.Th>Инструменты</Table.Th>
                <Table.Th>LLM</Table.Th>
                <Table.Th ta="right">Время ответа</Table.Th>
                <Table.Th>Статус</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {data.items.map((l) => (
                <Table.Tr key={l.id}>
                  <Table.Td style={{ whiteSpace: 'nowrap' }}>{dayjs(l.created_at).format('DD.MM HH:mm:ss')}</Table.Td>
                  <Table.Td>{l.user}</Table.Td>
                  <Table.Td ff="monospace">{l.endpoint}</Table.Td>
                  <Table.Td maw={280}>
                    <Tooltip label={l.query} multiline w={400} disabled={l.query.length < 60}>
                      <Text size="xs" lineClamp={2}>
                        {l.query}
                      </Text>
                    </Tooltip>
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4}>
                      {l.tools.map((t) => (
                        <Badge key={t} size="xs" variant="light" tt="none">
                          {t}
                        </Badge>
                      ))}
                    </Group>
                  </Table.Td>
                  <Table.Td>{l.llm_provider ?? '—'}</Table.Td>
                  <Table.Td ta="right">{(l.latency_ms / 1000).toFixed(1)} с</Table.Td>
                  <Table.Td>
                    <Tooltip label={l.error} disabled={!l.error}>
                      <Badge size="sm" color={l.status === 'ok' ? 'teal' : 'red'} variant="light">
                        {l.status === 'ok' ? 'ok' : 'ошибка'}
                      </Badge>
                    </Tooltip>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
      {data && data.total > PAGE && (
        <Group justify="flex-end" mt="sm">
          <Pagination size="sm" total={Math.ceil(data.total / PAGE)} value={page} onChange={setPage} />
        </Group>
      )}
    </Paper>
  );
}

const Ok = ({ v }: { v: boolean }) =>
  v ? <IconCheck size={16} color="var(--mantine-color-teal-6)" aria-label="да" /> : <IconX size={16} color="var(--mantine-color-red-6)" aria-label="нет" />;

function EvalTable({ run }: { run: EvalRun }) {
  return (
    <Table.ScrollContainer minWidth={800}>
      <Table fz="xs" striped styles={{ th: { whiteSpace: 'nowrap' } }}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>ID</Table.Th>
            <Table.Th>Вопрос</Table.Th>
            <Table.Th>Ожидаемые инструменты</Table.Th>
            <Table.Th>Вызванные</Table.Th>
            <Table.Th ta="center">Инстр.</Table.Th>
            <Table.Th ta="center">Слова</Table.Th>
            <Table.Th ta="right">Время</Table.Th>
            <Table.Th ta="center">Итог</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {run.results.map((r) => (
            <Table.Tr key={r.scenario_id}>
              <Table.Td ff="monospace" style={{ whiteSpace: 'nowrap' }}>
                {r.scenario_id}
              </Table.Td>
              <Table.Td maw={260}>
                <Tooltip label={r.answer_preview} multiline w={400}>
                  <Text size="xs">{r.question}</Text>
                </Tooltip>
              </Table.Td>
              <Table.Td ff="monospace">{r.expected_tools.join(', ')}</Table.Td>
              <Table.Td ff="monospace">{r.actual_tools.join(', ')}</Table.Td>
              <Table.Td ta="center">
                <Ok v={r.tools_ok} />
              </Table.Td>
              <Table.Td ta="center">
                <Ok v={r.keywords_ok} />
              </Table.Td>
              <Table.Td ta="right" style={{ whiteSpace: 'nowrap' }}>
                {(r.latency_ms / 1000).toFixed(1)} с
              </Table.Td>
              <Table.Td ta="center">
                <Badge size="sm" color={r.passed ? 'teal' : 'red'}>
                  {r.passed ? 'пройден' : 'провал'}
                </Badge>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

function EvalBlock() {
  const qc = useQueryClient();
  const runs = useQuery({ queryKey: ['eval-runs'], queryFn: api.evalRuns });
  const run = useMutation({
    mutationFn: api.runEval,
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['eval-runs'] });
      qc.invalidateQueries({ queryKey: ['admin-stats'] });
      qc.invalidateQueries({ queryKey: ['admin-logs'] });
      notifications.show({ color: r.passed === r.total ? 'teal' : 'yellow', message: `Пройдено ${r.passed} из ${r.total} сценариев` });
    },
    onError: (e) => notifications.show({ color: 'red', message: errorMessage(e) }),
  });

  return (
    <Paper withBorder p="md">
      <Group justify="space-between" mb="xs">
        <div>
          <Title order={5}>Оценка качества ассистента</Title>
          <Text size="xs" c="dimmed">
            Прогон демонстрационных сценариев: вызвал ли ассистент нужные инструменты и есть ли в ответе ключевые слова.
          </Text>
        </div>
        <Button leftSection={<IconPlayerPlay size={16} />} onClick={() => run.mutate()} loading={run.isPending}>
          Запустить оценку
        </Button>
      </Group>
      {run.isPending && (
        <Text size="sm" c="dimmed">
          Сценарии выполняются с настоящей LLM — это может занять несколько минут…
        </Text>
      )}
      {runs.error && <Alert color="red">{errorMessage(runs.error)}</Alert>}
      {runs.data?.items.length === 0 && !run.isPending && <Text c="dimmed">Прогонов ещё не было</Text>}
      {!!runs.data?.items.length && (
        <Accordion variant="separated" defaultValue={runs.data.items[0].id}>
          {runs.data.items.map((r) => (
            <Accordion.Item key={r.id} value={r.id}>
              <Accordion.Control>
                <Group gap="sm">
                  <Text size="sm">{dayjs(r.created_at).format('DD.MM.YYYY HH:mm')}</Text>
                  <Badge color={r.passed === r.total ? 'teal' : 'yellow'}>
                    {r.passed} / {r.total} · {((r.passed / r.total) * 100).toFixed(0)}%
                  </Badge>
                </Group>
              </Accordion.Control>
              <Accordion.Panel>
                <EvalTable run={r} />
              </Accordion.Panel>
            </Accordion.Item>
          ))}
        </Accordion>
      )}
    </Paper>
  );
}

export function AdminPage() {
  return (
    <Stack>
      <div>
        <Title order={2}>Администрирование</Title>
        <Text c="dimmed" size="sm">
          Статистика работы ассистента, журнал запросов и оценка качества на демонстрационных сценариях.
        </Text>
      </div>
      <StatsBlock />
      <EvalBlock />
      <LogsBlock />
    </Stack>
  );
}
