import { Badge, Group, Text, Timeline } from '@mantine/core';
import type { TraceStep } from '../api/types';
import { AGENT_TITLES } from './labels';

const COLOR = { ok: 'teal', error: 'red', skipped: 'gray' } as const;

export function TraceView({ trace }: { trace: TraceStep[] }) {
  return (
    <Timeline bulletSize={14} lineWidth={2}>
      {trace.map((t, i) => (
        <Timeline.Item
          key={i}
          color={COLOR[t.status]}
          title={
            <Group gap={6}>
              <Text size="sm" fw={600}>
                {AGENT_TITLES[t.agent] ?? t.agent}
              </Text>
              {t.tool && (
                <Badge size="xs" variant="light" ff="monospace">
                  {t.tool}
                </Badge>
              )}
              <Text size="xs" c="dimmed">
                {t.duration_ms} мс
              </Text>
            </Group>
          }
        >
          <Text size="xs" c="dimmed">
            {t.summary}
          </Text>
        </Timeline.Item>
      ))}
    </Timeline>
  );
}
