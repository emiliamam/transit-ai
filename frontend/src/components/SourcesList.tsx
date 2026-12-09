import { Badge, Group, Paper, Stack, Text } from '@mantine/core';
import { IconFileText } from '@tabler/icons-react';
import type { Source } from '../api/types';

export function SourcesList({ sources }: { sources: Source[] }) {
  if (!sources.length) return <Text size="sm" c="dimmed">Источники не использовались</Text>;
  return (
    <Stack gap="xs">
      {sources.map((s, i) => (
        <Paper key={s.chunk_id} withBorder p="xs" radius="sm">
          <Group justify="space-between" wrap="nowrap" mb={4}>
            <Group gap={6} wrap="nowrap" style={{ minWidth: 0 }}>
              <Badge size="sm" variant="light" circle>
                {i + 1}
              </Badge>
              <IconFileText size={16} />
              <Text size="sm" fw={600} lineClamp={1}>
                {s.document_title}
              </Text>
              {s.page != null && (
                <Text size="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
                  стр. {s.page}
                </Text>
              )}
            </Group>
            <Badge
              size="sm"
              variant="outline"
              color={s.score > 0.75 ? 'teal' : s.score > 0.5 ? 'yellow' : 'gray'}
              style={{ flexShrink: 0 }}
              title="Релевантность фрагмента (0–1)"
            >
              {s.score.toFixed(2)}
            </Badge>
          </Group>
          <Text size="sm" c="dimmed" style={{ whiteSpace: 'pre-wrap' }}>
            {s.text}
          </Text>
        </Paper>
      ))}
    </Stack>
  );
}
