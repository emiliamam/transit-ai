import { Alert, Badge, Card, Group, SimpleGrid, Skeleton, Stack, Text, Title } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { errorMessage } from '../api/client';
import { api } from '../api/endpoints';
import { METRIC_LABELS, MODEL_STATUS, scalarMetrics } from '../components/labels';

export function ModelsPage() {
  const { data, isLoading, error } = useQuery({ queryKey: ['models'], queryFn: api.listModels });

  return (
    <Stack>
      <div>
        <Title order={2}>ML-модели</Title>
        <Text c="dimmed" size="sm">
          Пять обученных моделей, которые ассистент вызывает как инструменты. Откройте модель, чтобы посмотреть метрики,
          ограничения и запустить прогноз напрямую, без LLM.
        </Text>
      </div>
      {error && <Alert color="red">{errorMessage(error)}</Alert>}
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
        {isLoading && [1, 2, 3].map((i) => <Skeleton key={i} h={180} />)}
        {data?.items.map((m) => (
          <Card key={m.model_id} withBorder component={Link} to={`/models/${m.model_id}`} style={{ textDecoration: 'none' }}>
            <Group justify="space-between" mb="xs">
              <Badge variant="light" size="lg">
                {m.number}
              </Badge>
              <Badge color={MODEL_STATUS[m.status].color} variant="dot">
                {MODEL_STATUS[m.status].label}
              </Badge>
            </Group>
            <Text fw={700}>{m.title}</Text>
            <Text size="sm" c="dimmed">
              {m.algorithm} · v{m.version}
            </Text>
            <Text size="xs" c="dimmed" mt={4} lineClamp={1}>
              {m.dataset}
            </Text>
            <Group gap="lg" mt="md">
              {scalarMetrics(m.metrics)
                .slice(0, 3)
                .map(([k, v]) => (
                  <div key={k}>
                    <Text size="xl" fw={700} lh={1}>
                      {v.toFixed(3)}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {METRIC_LABELS[k] ?? k}
                    </Text>
                  </div>
                ))}
            </Group>
          </Card>
        ))}
      </SimpleGrid>
    </Stack>
  );
}
