import { Badge, Button, Group, NavLink, ScrollArea, Skeleton, Stack, Text } from '@mantine/core';
import { IconAlertTriangle, IconMessage, IconPlus } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { Link } from 'react-router-dom';
import { api } from '../../api/endpoints';

export function ChatList({ activeId, onNew, creating }: { activeId?: string; onNew: () => void; creating: boolean }) {
  const { data, isLoading } = useQuery({ queryKey: ['chats'], queryFn: () => api.listChats(200) });

  return (
    <Stack gap="xs" h="100%">
      <Button leftSection={<IconPlus size={16} />} onClick={onNew} loading={creating} variant="light">
        Новый диалог
      </Button>
      <ScrollArea flex={1} type="auto">
        {isLoading && [1, 2, 3].map((i) => <Skeleton key={i} h={44} mb={6} />)}
        {data?.items.length === 0 && (
          <Text size="sm" c="dimmed" ta="center" mt="md">
            Диалогов пока нет
          </Text>
        )}
        {data?.items.map((c) => (
          <NavLink
            key={c.id}
            component={Link}
            to={`/chat/${c.id}`}
            active={c.id === activeId}
            leftSection={c.mode === 'incident' ? <IconAlertTriangle size={16} color="orange" /> : <IconMessage size={16} />}
            label={<Text size="sm" lineClamp={1}>{c.title}</Text>}
            description={
              <Group gap={4}>
                <Text size="xs" c="dimmed">
                  {dayjs(c.updated_at).format('DD.MM HH:mm')}
                </Text>
                {c.mode === 'incident' && (
                  <Badge size="xs" color="orange" variant="light">
                    инцидент
                  </Badge>
                )}
              </Group>
            }
            style={{ borderRadius: 8 }}
          />
        ))}
      </ScrollArea>
    </Stack>
  );
}
