import {
  ActionIcon,
  Alert,
  Box,
  Button,
  Center,
  Drawer,
  Group,
  Loader,
  Menu,
  Modal,
  Paper,
  ScrollArea,
  Stack,
  Text,
  TextInput,
  ThemeIcon,
  Title,
  Tooltip,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import {
  IconAlertTriangle,
  IconDeviceFloppy,
  IconDots,
  IconEraser,
  IconMenu2,
  IconMessageChatbot,
  IconPencil,
  IconTrash,
} from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { errorMessage } from '../api/client';
import { api } from '../api/endpoints';
import type { ChatDetail, FileRef, LlmChoice } from '../api/types';
import { useElapsed } from '../hooks/useElapsed';
import { useSpeechSynthesis } from '../hooks/useSpeech';
import { ChatList } from './chat/ChatList';
import { Composer } from './chat/Composer';
import { MessageView, PendingMessage } from './chat/MessageView';

const EXAMPLES = [
  'Сильный ливень, на перекрёстке столкнулись две машины, есть пострадавший. Что делать?',
  'Какой регламент действий при утечке топлива на трассе?',
  'Какая сейчас погода в Нью-Йорке и как она влияет на риск ДТП?',
  'Accident on I-95 northbound, two lanes blocked',
];

export function ChatPage() {
  const { chatId } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const viewport = useRef<HTMLDivElement>(null);
  const tts = useSpeechSynthesis();
  const [renameOpen, rename] = useDisclosure(false);
  const [listOpen, list] = useDisclosure(false);
  // на узком экране список диалогов в выдвижной панели — закрываем её при переходе
  useEffect(() => list.close(), [chatId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [newTitle, setNewTitle] = useState('');
  const [pending, setPending] = useState<{ text: string; attachments: number } | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  const chat = useQuery({
    queryKey: ['chat', chatId],
    queryFn: () => api.getChat(chatId!),
    enabled: !!chatId,
  });

  const create = useMutation({
    mutationFn: () => api.createChat(),
    onSuccess: (c) => {
      qc.invalidateQueries({ queryKey: ['chats'] });
      navigate(`/chat/${c.id}`);
    },
    onError: (e) => notifications.show({ color: 'red', message: errorMessage(e) }),
  });

  const send = useMutation({
    mutationFn: async (v: { content: string; attachments: FileRef[]; llm: LlmChoice }) => {
      let id = chatId;
      if (!id) {
        const c = await api.createChat();
        id = c.id;
        navigate(`/chat/${id}`, { replace: true });
      }
      const r = await api.sendMessage(id, { content: v.content, attachments: v.attachments.map((a) => a.id), llm: v.llm });
      return { id, r };
    },
    onMutate: (v) => {
      setSendError(null);
      setPending({ text: v.content, attachments: v.attachments.length });
    },
    onSuccess: ({ id, r }) => {
      qc.setQueryData<ChatDetail>(['chat', id], (old) =>
        old ? { ...old, messages: [...old.messages, r.user_message, r.assistant_message] } : old,
      );
      qc.invalidateQueries({ queryKey: ['chat', id] });
      qc.invalidateQueries({ queryKey: ['chats'] });
    },
    onError: (e) => setSendError(errorMessage(e)),
    onSettled: () => setPending(null),
  });

  const elapsed = useElapsed(send.isPending);

  const clear = useMutation({
    mutationFn: () => api.clearChat(chatId!),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['chat', chatId] });
      qc.invalidateQueries({ queryKey: ['chats'] });
      notifications.show({ message: 'История диалога очищена' });
    },
  });
  const remove = useMutation({
    mutationFn: () => api.deleteChat(chatId!),
    onSuccess: () => {
      qc.removeQueries({ queryKey: ['chat', chatId] });
      qc.invalidateQueries({ queryKey: ['chats'] });
      navigate('/chat');
    },
  });
  const doRename = useMutation({
    mutationFn: (t: string) => api.renameChat(chatId!, t),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['chat', chatId] });
      qc.invalidateQueries({ queryKey: ['chats'] });
      rename.close();
    },
  });
  const exportChat = useMutation({
    mutationFn: () => api.exportChat(chatId!),
    onError: (e) => notifications.show({ color: 'red', message: errorMessage(e) }),
  });

  const messages = chat.data?.messages ?? [];
  useEffect(() => {
    viewport.current?.scrollTo({ top: viewport.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length, pending]);

  const confirm = (title: string, text: string, onConfirm: () => void) =>
    modals.openConfirmModal({
      title,
      children: <Text size="sm">{text}</Text>,
      labels: { confirm: 'Да', cancel: 'Отмена' },
      confirmProps: { color: 'red' },
      onConfirm,
    });

  const header = chat.data && (
    <Group justify="space-between" wrap="nowrap" pb="xs" style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
      <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
        {chat.data.mode === 'incident' && <IconAlertTriangle size={18} color="orange" />}
        <Title order={4} lineClamp={1}>
          {chat.data.title}
        </Title>
        {chat.data.incident_id && (
          <Button component={Link} to={`/incident/${chat.data.incident_id}`} size="compact-xs" variant="light" color="orange">
            к инциденту
          </Button>
        )}
      </Group>
      <Group gap={4} wrap="nowrap">
        <Tooltip label="Сохранить диалог (.md)">
          <ActionIcon variant="subtle" onClick={() => exportChat.mutate()} loading={exportChat.isPending} disabled={!messages.length}>
            <IconDeviceFloppy size={18} />
          </ActionIcon>
        </Tooltip>
        <Tooltip label="Очистить диалог">
          <ActionIcon
            variant="subtle"
            color="orange"
            disabled={!messages.length}
            onClick={() => confirm('Очистить диалог?', 'Все сообщения будут удалены, сам диалог останется.', () => clear.mutate())}
          >
            <IconEraser size={18} />
          </ActionIcon>
        </Tooltip>
        <Menu position="bottom-end">
          <Menu.Target>
            <ActionIcon variant="subtle" color="gray">
              <IconDots size={18} />
            </ActionIcon>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Item
              leftSection={<IconPencil size={14} />}
              onClick={() => {
                setNewTitle(chat.data!.title);
                rename.open();
              }}
            >
              Переименовать
            </Menu.Item>
            <Menu.Item
              color="red"
              leftSection={<IconTrash size={14} />}
              onClick={() => confirm('Удалить диалог?', 'Диалог и его история будут удалены безвозвратно.', () => remove.mutate())}
            >
              Удалить
            </Menu.Item>
          </Menu.Dropdown>
        </Menu>
      </Group>
    </Group>
  );

  const empty = !chatId || (chat.data && messages.length === 0 && !pending);

  return (
    <Group align="stretch" gap="md" h="calc(100dvh - 56px - 2 * var(--mantine-spacing-md))" wrap="nowrap">
      <Box w={260} visibleFrom="md">
        <ChatList activeId={chatId} onNew={() => create.mutate()} creating={create.isPending} />
      </Box>

      <Stack flex={1} gap="xs" style={{ minWidth: 0 }}>
        <Button
          hiddenFrom="md"
          variant="light"
          size="compact-sm"
          leftSection={<IconMenu2 size={16} />}
          onClick={list.open}
          w="fit-content"
        >
          Диалоги
        </Button>
        {header}
        {chat.isError && <Alert color="red">{errorMessage(chat.error)}</Alert>}

        <ScrollArea flex={1} viewportRef={viewport} type="auto">
          {chat.isLoading && (
            <Center h={200}>
              <Loader />
            </Center>
          )}
          {empty && (
            <Center h="100%" mih={300}>
              <Stack align="center" maw={560}>
                <ThemeIcon size={56} radius="xl" variant="light">
                  <IconMessageChatbot size={32} />
                </ThemeIcon>
                <Title order={3}>Чем помочь?</Title>
                <Text c="dimmed" ta="center" size="sm">
                  Опишите происшествие — ассистент оценит его ML-моделями, найдёт регламент в базе знаний и предложит
                  действия. Можно приложить фото повреждений или таблицу, говорить голосом.
                </Text>
                <Stack gap={6} w="100%">
                  {EXAMPLES.map((e) => (
                    <Paper
                      key={e}
                      withBorder
                      p="xs"
                      radius="md"
                      style={{ cursor: 'pointer' }}
                      onClick={() => send.mutate({ content: e, attachments: [], llm: 'auto' })}
                    >
                      <Text size="sm">{e}</Text>
                    </Paper>
                  ))}
                </Stack>
              </Stack>
            </Center>
          )}
          <Stack gap="md" p="xs">
            {messages.map((m) => (
              <MessageView
                key={m.id}
                m={m}
                chatId={chatId!}
                speakingId={tts.speakingId}
                onSpeak={tts.supported ? tts.speak : undefined}
              />
            ))}
            {pending && (
              <>
                <PendingMessage {...pending} />
                <Group gap="xs">
                  <Loader size="sm" type="dots" />
                  <Text size="sm" c="dimmed">
                    Ассистент анализирует запрос… {elapsed} с{elapsed > 20 && ' (сложный запрос: модели, база знаний и LLM)'}
                  </Text>
                </Group>
              </>
            )}
            {sendError && (
              <Alert color="red" title="Ответ не получен" withCloseButton onClose={() => setSendError(null)}>
                {sendError}
              </Alert>
            )}
          </Stack>
        </ScrollArea>

        <Composer busy={send.isPending} onSend={(content, attachments, llm) => send.mutate({ content, attachments, llm })} />
      </Stack>

      <Drawer opened={listOpen} onClose={list.close} title="Диалоги" size={300} hiddenFrom="md">
        <Box h="calc(100dvh - 90px)">
          <ChatList activeId={chatId} onNew={() => create.mutate()} creating={create.isPending} />
        </Box>
      </Drawer>

      <Modal opened={renameOpen} onClose={rename.close} title="Переименовать диалог">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newTitle.trim()) doRename.mutate(newTitle.trim());
          }}
        >
          <TextInput value={newTitle} onChange={(e) => setNewTitle(e.currentTarget.value)} data-autofocus maxLength={200} />
          <Group justify="flex-end" mt="md">
            <Button type="submit" loading={doRename.isPending}>
              Сохранить
            </Button>
          </Group>
        </form>
      </Modal>
    </Group>
  );
}
