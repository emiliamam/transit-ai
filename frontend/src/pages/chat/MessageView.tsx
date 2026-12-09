import { ActionIcon, Badge, Box, CopyButton, Group, Paper, SimpleGrid, Stack, Tabs, Text, Tooltip } from '@mantine/core';
import {
  IconBrain,
  IconCheck,
  IconCopy,
  IconFileSpreadsheet,
  IconFileText,
  IconListDetails,
  IconPlayerStop,
  IconRoute,
  IconThumbDown,
  IconThumbUp,
  IconVolume,
} from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useState } from 'react';
import { api } from '../../api/endpoints';
import type { ChatDetail, Message } from '../../api/types';
import { AuthImage } from '../../components/AuthImage';
import { Markdown } from '../../components/Markdown';
import { ModelResultCard } from '../../components/ModelResultCard';
import { SourcesList } from '../../components/SourcesList';
import { TraceView } from '../../components/TraceView';

function Attachments({ m }: { m: Message }) {
  if (!m.attachments.length) return null;
  return (
    <Group gap="xs" mt="xs">
      {m.attachments.map((a) =>
        a.purpose === 'image' ? (
          <AuthImage key={a.id} fileId={a.id} h={90} w={120} radius="sm" fit="cover" alt={a.filename} />
        ) : (
          <Badge
            key={a.id}
            variant="white"
            leftSection={a.purpose === 'table' ? <IconFileSpreadsheet size={14} /> : <IconFileText size={14} />}
          >
            {a.filename}
          </Badge>
        ),
      )}
    </Group>
  );
}

interface Props {
  m: Message;
  chatId: string;
  speakingId: string | null;
  onSpeak?: (id: string, text: string) => void;
}

export function MessageView({ m, chatId, speakingId, onSpeak }: Props) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<string | null>(null);

  const fb = useMutation({
    mutationFn: (rating: 1 | -1) => api.feedback(m.id, rating),
    onSuccess: (_, rating) =>
      qc.setQueryData<ChatDetail>(['chat', chatId], (old) =>
        old ? { ...old, messages: old.messages.map((x) => (x.id === m.id ? { ...x, feedback: rating } : x)) } : old,
      ),
  });

  if (m.role === 'user') {
    return (
      <Group justify="flex-end">
        <Paper bg="indigo.0" p="sm" radius="lg" maw="75%">
          <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
            {m.content}
          </Text>
          <Attachments m={m} />
          <Text size="xs" c="dimmed" ta="right" mt={4}>
            {dayjs(m.created_at).format('HH:mm')}
          </Text>
        </Paper>
      </Group>
    );
  }

  const ml = m.ml_results ?? [];
  const sources = m.sources ?? [];
  const trace = m.trace ?? [];
  const anyMock = ml.some((r) => r.mock) || m.llm?.provider === 'mock';

  return (
    <Paper withBorder p="md" radius="lg" maw="92%">
      <Markdown>{m.content}</Markdown>

      {(ml.length > 0 || sources.length > 0 || trace.length > 0) && (
        <Tabs value={tab} onChange={(v) => setTab(v === tab ? null : v)} mt="sm" variant="pills" radius="xl">
          <Tabs.List>
            {ml.length > 0 && (
              <Tabs.Tab value="ml" leftSection={<IconBrain size={14} />}>
                Результаты ML · {ml.length}
              </Tabs.Tab>
            )}
            {sources.length > 0 && (
              <Tabs.Tab value="sources" leftSection={<IconListDetails size={14} />}>
                Источники · {sources.length}
              </Tabs.Tab>
            )}
            {trace.length > 0 && (
              <Tabs.Tab value="trace" leftSection={<IconRoute size={14} />}>
                Как получен ответ
              </Tabs.Tab>
            )}
          </Tabs.List>
          <Box pt="sm">
            <Tabs.Panel value="ml">
              <SimpleGrid cols={{ base: 1, md: 2 }} spacing="xs">
                {ml.map((r, i) => (
                  <ModelResultCard key={i} r={r} />
                ))}
              </SimpleGrid>
            </Tabs.Panel>
            <Tabs.Panel value="sources">
              <SourcesList sources={sources} />
            </Tabs.Panel>
            <Tabs.Panel value="trace">
              <TraceView trace={trace} />
            </Tabs.Panel>
          </Box>
        </Tabs>
      )}

      <Group justify="space-between" mt="sm" gap="xs">
        <Group gap={6}>
          <Text size="xs" c="dimmed">
            {dayjs(m.created_at).format('HH:mm')}
          </Text>
          {m.llm && (
            <Tooltip label={`Время ответа LLM: ${(m.llm.latency_ms / 1000).toFixed(1)} с`}>
              <Badge size="xs" variant="light" color={m.llm.provider === 'fallback' ? 'orange' : 'gray'}>
                {m.llm.provider === 'primary' ? 'основная' : m.llm.provider === 'fallback' ? 'запасная' : 'mock'} ·{' '}
                {m.llm.model}
              </Badge>
            </Tooltip>
          )}
          {anyMock && (
            <Badge size="xs" color="orange">
              тестовые данные
            </Badge>
          )}
        </Group>
        <Group gap={2}>
          {onSpeak && (
            <Tooltip label={speakingId === m.id ? 'Остановить' : 'Озвучить'}>
              <ActionIcon variant="subtle" color="gray" onClick={() => onSpeak(m.id, m.content)}>
                {speakingId === m.id ? <IconPlayerStop size={16} /> : <IconVolume size={16} />}
              </ActionIcon>
            </Tooltip>
          )}
          <CopyButton value={m.content}>
            {({ copied, copy }) => (
              <Tooltip label={copied ? 'Скопировано' : 'Копировать'}>
                <ActionIcon variant="subtle" color={copied ? 'teal' : 'gray'} onClick={copy}>
                  {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
                </ActionIcon>
              </Tooltip>
            )}
          </CopyButton>
          <Tooltip label="Полезный ответ">
            <ActionIcon
              variant={m.feedback === 1 ? 'light' : 'subtle'}
              color={m.feedback === 1 ? 'teal' : 'gray'}
              onClick={() => fb.mutate(1)}
              loading={fb.isPending && fb.variables === 1}
            >
              <IconThumbUp size={16} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label="Плохой ответ">
            <ActionIcon
              variant={m.feedback === -1 ? 'light' : 'subtle'}
              color={m.feedback === -1 ? 'red' : 'gray'}
              onClick={() => fb.mutate(-1)}
              loading={fb.isPending && fb.variables === -1}
            >
              <IconThumbDown size={16} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </Group>
    </Paper>
  );
}

export function PendingMessage({ text, attachments }: { text: string; attachments: number }) {
  return (
    <Stack gap="xs">
      <Group justify="flex-end">
        <Paper bg="indigo.0" p="sm" radius="lg" maw="75%" opacity={0.7}>
          <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>
            {text}
          </Text>
          {attachments > 0 && (
            <Text size="xs" c="dimmed">
              вложений: {attachments}
            </Text>
          )}
        </Paper>
      </Group>
    </Stack>
  );
}
