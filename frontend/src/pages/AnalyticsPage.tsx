import { BarChart } from '@mantine/charts';
import {
  Alert,
  Badge,
  Group,
  Paper,
  Progress,
  Select,
  SimpleGrid,
  Skeleton,
  Stack,
  Table,
  Text,
  Title,
  UnstyledButton,
} from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { CircleMarker, MapContainer, TileLayer, Tooltip as MapTooltip } from 'react-leaflet';
import { errorMessage } from '../api/client';
import { api } from '../api/endpoints';
import type { Cluster, CountRow } from '../api/types';
import { SERIES_1, SEVERITY_RAMP } from '../components/chartColors';

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const fmt = (n: number) => n.toLocaleString('ru-RU');

/** Одна серия → один цвет, без легенды: заголовок называет, что показано. */
function CountChart({ title, rows, label = (k: string) => k, h = 200 }: { title: string; rows: CountRow[]; label?: (k: string) => string; h?: number }) {
  const data = rows.map((r) => ({ key: label(r.key), count: r.count }));
  return (
    <Paper withBorder p="md">
      <Text fw={600} size="sm" mb="xs">
        {title}
      </Text>
      <BarChart
        h={h}
        data={data}
        dataKey="key"
        series={[{ name: 'count', color: SERIES_1, label: 'ДТП' }]}
        tickLine="none"
        gridAxis="y"
        strokeDasharray="2 4"
        valueFormatter={fmt}
        barProps={{ radius: [4, 4, 0, 0] }}
        withTooltip
        tooltipAnimationDuration={0}
      />
    </Paper>
  );
}

function ClusterCard({ c, active, onClick }: { c: Cluster; active: boolean; onClick: () => void }) {
  return (
    <UnstyledButton onClick={onClick} aria-pressed={active}>
      <Paper withBorder p="sm" h="100%" style={active ? { borderColor: 'var(--mantine-color-indigo-6)', borderWidth: 2 } : undefined}>
        <Group justify="space-between" mb={4}>
          <Badge variant="light">Кластер {c.cluster_id}</Badge>
          <Text size="xs" c="dimmed">
            Severity ≈ {c.avg_severity.toFixed(1)}
          </Text>
        </Group>
        <Text fw={600} size="sm" lh={1.3}>
          {c.name}
        </Text>
        <Text size="xs" c="dimmed" mt={4}>
          {fmt(c.size)} ДТП · {(c.share * 100).toFixed(1)}%
        </Text>
        <Stack gap={4} mt="xs">
          {c.profile.map((p) => (
            <div key={p.feature}>
              <Group justify="space-between" gap={4}>
                <Text size="xs">
                  {p.feature}: <b>{p.value}</b>
                </Text>
                <Text size="xs" c="dimmed">
                  {(p.share * 100).toFixed(0)}%
                </Text>
              </Group>
              <Progress value={p.share * 100} size={4} color={SERIES_1} />
            </div>
          ))}
        </Stack>
      </Paper>
    </UnstyledButton>
  );
}

export function AnalyticsPage() {
  const [clusterId, setClusterId] = useState<number | null>(null);
  const [severity, setSeverity] = useState<number | null>(null);

  const clusters = useQuery({ queryKey: ['clusters'], queryFn: api.clusters, staleTime: Infinity });
  const summary = useQuery({ queryKey: ['summary', clusterId], queryFn: () => api.summary(clusterId) });
  const points = useQuery({
    queryKey: ['points', clusterId, severity],
    queryFn: () => api.points({ cluster_id: clusterId, severity, limit: 2000 }),
  });

  const clusterOptions = useMemo(
    () => [
      { value: 'all', label: 'Все кластеры' },
      ...(clusters.data?.clusters.map((c) => ({ value: String(c.cluster_id), label: `${c.cluster_id}. ${c.name}` })) ?? []),
    ],
    [clusters.data],
  );
  const centers = (clusters.data?.clusters ?? []).filter((c) => c.center && (clusterId === null || c.cluster_id === clusterId));

  return (
    <Stack>
      <div>
        <Title order={2}>Аналитика ДТП</Title>
        <Text c="dimmed" size="sm">
          Модель 04 разбила исторические ДТП (US Accidents) на группы со схожими условиями. Выберите кластер, чтобы
          отфильтровать карту и графики.
        </Text>
      </div>

      {(clusters.error || summary.error) && <Alert color="red">{errorMessage(clusters.error ?? summary.error)}</Alert>}

      {/* Фильтры — одной строкой над графиками */}
      <Group gap="sm" align="flex-end">
        <Select
          label="Кластер"
          data={clusterOptions}
          value={clusterId === null ? 'all' : String(clusterId)}
          onChange={(v) => setClusterId(!v || v === 'all' ? null : Number(v))}
          w={340}
          allowDeselect={false}
        />
        <Select
          label="Severity на карте"
          data={[{ value: 'all', label: 'Все' }, ...[1, 2, 3, 4].map((s) => ({ value: String(s), label: String(s) }))]}
          value={severity === null ? 'all' : String(severity)}
          onChange={(v) => setSeverity(!v || v === 'all' ? null : Number(v))}
          w={160}
          allowDeselect={false}
        />
        {clusters.data && (
          <Text size="xs" c="dimmed" pb={8}>
            {clusters.data.algorithm} v{clusters.data.model_version} ·{' '}
            {Object.entries(clusters.data.metrics)
              .map(([k, v]) => `${k} = ${v.toFixed(2)}`)
              .join(', ')}{' '}
            · всего {fmt(clusters.data.total_points)} ДТП
          </Text>
        )}
      </Group>

      <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }}>
        {clusters.isLoading && [1, 2, 3, 4].map((i) => <Skeleton key={i} h={170} />)}
        {clusters.data?.clusters.map((c) => (
          <ClusterCard
            key={c.cluster_id}
            c={c}
            active={clusterId === c.cluster_id}
            onClick={() => setClusterId(clusterId === c.cluster_id ? null : c.cluster_id)}
          />
        ))}
      </SimpleGrid>

      <Paper withBorder p="md">
        <Group justify="space-between" mb="xs">
          <Text fw={600} size="sm">
            Карта ДТП {points.data && <Text span c="dimmed" size="xs">· показано {fmt(points.data.items.length)} точек</Text>}
          </Text>
          <Group gap="sm">
            {[1, 2, 3, 4].map((s) => (
              <Group key={s} gap={4}>
                <span style={{ width: 10, height: 10, borderRadius: 5, background: SEVERITY_RAMP[s], display: 'inline-block' }} />
                <Text size="xs">Severity {s}</Text>
              </Group>
            ))}
            <Group gap={4}>
              <span style={{ width: 12, height: 12, borderRadius: 6, border: '2px dashed #191919', display: 'inline-block' }} />
              <Text size="xs">центр кластера</Text>
            </Group>
          </Group>
        </Group>
        <MapContainer center={[39, -97]} zoom={4} style={{ height: 420 }} preferCanvas scrollWheelZoom>
          <TileLayer attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          {points.data?.items.map((p, i) => (
            <CircleMarker
              key={i}
              center={[p.latitude, p.longitude]}
              radius={4}
              pathOptions={{ color: '#ffffff', weight: 1, fillColor: SEVERITY_RAMP[p.severity] ?? SERIES_1, fillOpacity: 0.85 }}
            >
              <MapTooltip>
                Severity {p.severity} · кластер {p.cluster_id}
                <br />
                {new Date(p.occurred_at).toLocaleString('ru-RU')}
              </MapTooltip>
            </CircleMarker>
          ))}
          {centers.map((c) => (
            <CircleMarker
              key={`c${c.cluster_id}`}
              center={[c.center!.latitude, c.center!.longitude]}
              radius={14}
              pathOptions={{ color: '#191919', weight: 2, dashArray: '4 3', fillOpacity: 0 }}
            >
              <MapTooltip permanent direction="top" offset={[0, -12]}>
                {c.cluster_id}. {c.name}
              </MapTooltip>
            </CircleMarker>
          ))}
        </MapContainer>
      </Paper>

      {summary.isLoading && <Skeleton h={220} />}
      {summary.data && (
        <>
          <Text size="sm" c="dimmed">
            Распределения {clusterId === null ? 'по всем ДТП' : `в кластере ${clusterId}`}: {fmt(summary.data.total)} записей
          </Text>
          <SimpleGrid cols={{ base: 1, md: 2 }}>
            <CountChart title="ДТП по категории Severity" rows={summary.data.by_severity} />
            <CountChart title="ДТП по дням недели" rows={summary.data.by_weekday} label={(k) => WEEKDAYS[Number(k)] ?? k} />
          </SimpleGrid>
          <CountChart title="ДТП по часу суток" rows={summary.data.by_hour} label={(k) => `${k}:00`} />
          <SimpleGrid cols={{ base: 1, md: 2 }}>
            <CountChart title="ДТП по погоде" rows={summary.data.by_weather} />
            <CountChart title="ДТП по штатам (топ)" rows={summary.data.by_state} />
          </SimpleGrid>
          <Paper withBorder p="md">
            <Text fw={600} size="sm" mb="xs">
              Таблица кластеров
            </Text>
            <Table fz="sm" striped>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>#</Table.Th>
                  <Table.Th>Название</Table.Th>
                  <Table.Th ta="right">ДТП</Table.Th>
                  <Table.Th ta="right">Доля</Table.Th>
                  <Table.Th ta="right">Средняя Severity</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {clusters.data?.clusters.map((c) => (
                  <Table.Tr key={c.cluster_id}>
                    <Table.Td>{c.cluster_id}</Table.Td>
                    <Table.Td>{c.name}</Table.Td>
                    <Table.Td ta="right">{fmt(c.size)}</Table.Td>
                    <Table.Td ta="right">{(c.share * 100).toFixed(1)}%</Table.Td>
                    <Table.Td ta="right">{c.avg_severity.toFixed(2)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Paper>
        </>
      )}
    </Stack>
  );
}
