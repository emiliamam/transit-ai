import { Badge, Button, Group, NavLink, ScrollArea, Skeleton, Stack, Text } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { Link } from 'react-router-dom';
import { api } from '../../api/endpoints';
import { SEVERITY_COLORS } from '../../components/labels';

export function IncidentHistory({ activeId }: { activeId?: string }) {
  const { data, isLoading } = useQuery({ queryKey: ['incidents'], queryFn: () => api.listIncidents(200) });
  return (
    <Stack gap="xs" h="100%">
      <Button component={Link} to="/incident" variant="light" leftSection={<IconPlus size={16} />}>
        Новый анализ
      </Button>
      <Text size="xs" c="dimmed" fw={600} tt="uppercase">
        История
      </Text>
      <ScrollArea flex={1} type="auto">
        {isLoading && [1, 2].map((i) => <Skeleton key={i} h={52} mb={6} />)}
        {data?.items.length === 0 && (
          <Text size="sm" c="dimmed">
            Анализов пока нет
          </Text>
        )}
        {data?.items.map((i) => (
          <NavLink
            key={i.id}
            component={Link}
            to={`/incident/${i.id}`}
            active={i.id === activeId}
            style={{ borderRadius: 8 }}
            label={
              <Text size="sm" lineClamp={2}>
                {i.description || '(без описания)'}
              </Text>
            }
            description={
              <Group gap={4} mt={2}>
                <Text size="xs" c="dimmed">
                  {dayjs(i.created_at).format('DD.MM HH:mm')}
                </Text>
                {i.version > 1 && (
                  <Badge size="xs" variant="outline">
                    v{i.version}
                  </Badge>
                )}
                {i.severity != null && (
                  <Badge size="xs" color={SEVERITY_COLORS[i.severity]}>
                    S{i.severity}
                  </Badge>
                )}
                {i.message_class && (
                  <Badge size="xs" variant="light">
                    {i.message_class}
                  </Badge>
                )}
              </Group>
            }
          />
        ))}
      </ScrollArea>
    </Stack>
  );
}
