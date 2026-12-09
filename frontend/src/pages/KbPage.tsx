import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Grid,
  Group,
  NumberInput,
  Paper,
  Skeleton,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core';
import { Dropzone } from '@mantine/dropzone';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { IconFileUpload, IconSearch, IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useState } from 'react';
import { errorMessage } from '../api/client';
import { api } from '../api/endpoints';
import { FILE_RULES, checkFile } from '../api/files';
import { useAuth } from '../auth/AuthContext';
import { SourcesList } from '../components/SourcesList';

function UploadPanel() {
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const upload = useMutation({
    mutationFn: (f: File) => api.uploadKb(f, title.trim() || undefined),
    onSuccess: (d) => {
      setTitle('');
      qc.invalidateQueries({ queryKey: ['kb'] });
      qc.invalidateQueries({ queryKey: ['health'] });
      notifications.show({
        color: d.status === 'indexed' ? 'teal' : 'red',
        message: d.status === 'indexed' ? `«${d.title}» проиндексирован: ${d.chunks} фрагментов` : `Ошибка индексации: ${d.error}`,
      });
    },
    onError: (e) => notifications.show({ color: 'red', title: 'Документ не загружен', message: errorMessage(e) }),
  });
  const rule = FILE_RULES.document;

  return (
    <Paper withBorder p="md">
      <Title order={5} mb="xs">
        Добавить документ
      </Title>
      <Stack gap="xs">
        <TextInput
          label="Название (необязательно)"
          placeholder="По умолчанию — имя файла"
          value={title}
          onChange={(e) => setTitle(e.currentTarget.value)}
          size="xs"
        />
        <Dropzone
          onDrop={(f) => {
            const problem = checkFile(f[0], 'document');
            if (problem) notifications.show({ color: 'red', message: problem });
            else upload.mutate(f[0]);
          }}
          onReject={() => notifications.show({ color: 'red', message: `Допустимы PDF, DOCX, TXT до ${rule.maxMb} МБ` })}
          maxSize={rule.maxMb * 1024 * 1024}
          multiple={false}
          loading={upload.isPending}
          accept={{
            'application/pdf': ['.pdf'],
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
            'text/plain': ['.txt'],
          }}
        >
          <Group justify="center" mih={80} style={{ pointerEvents: 'none' }}>
            <IconFileUpload size={32} stroke={1.5} />
            <div>
              <Text size="sm">Перетащите регламент или инструкцию</Text>
              <Text size="xs" c="dimmed">
                PDF, DOCX, TXT до {rule.maxMb} МБ. Индексация идёт сразу.
              </Text>
            </div>
          </Group>
        </Dropzone>
      </Stack>
    </Paper>
  );
}

function SearchPanel() {
  const [query, setQuery] = useState('');
  const [topK, setTopK] = useState(5);
  const search = useMutation({ mutationFn: () => api.searchKb(query.trim(), topK) });

  return (
    <Paper withBorder p="md">
      <Title order={5} mb="xs">
        Поиск по базе знаний
      </Title>
      <Text size="xs" c="dimmed" mb="xs">
        Тот же поиск, которым пользуется агент базы знаний: показывает, какие фрагменты попадут в ответ ассистента.
      </Text>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (query.trim()) search.mutate();
        }}
      >
        <Group align="flex-end" gap="xs">
          <TextInput
            flex={1}
            placeholder="Например: действия при ДТП с пострадавшими"
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
            leftSection={<IconSearch size={16} />}
          />
          <NumberInput w={90} label="top_k" min={1} max={20} value={topK} onChange={(v) => setTopK(Number(v) || 5)} />
          <Button type="submit" loading={search.isPending} disabled={!query.trim()}>
            Найти
          </Button>
        </Group>
      </form>
      <Stack mt="md">
        {search.isError && <Alert color="red">{errorMessage(search.error)}</Alert>}
        {search.data && <SourcesList sources={search.data.items} />}
      </Stack>
    </Paper>
  );
}

export function KbPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const qc = useQueryClient();
  const docs = useQuery({ queryKey: ['kb'], queryFn: api.listKb });
  const remove = useMutation({
    mutationFn: (id: string) => api.deleteKb(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['kb'] });
      qc.invalidateQueries({ queryKey: ['health'] });
    },
    onError: (e) => notifications.show({ color: 'red', message: errorMessage(e) }),
  });

  const confirmDelete = (id: string, title: string) =>
    modals.openConfirmModal({
      title: 'Удалить документ?',
      children: <Text size="sm">«{title}» и все его фрагменты будут удалены из базы знаний.</Text>,
      labels: { confirm: 'Удалить', cancel: 'Отмена' },
      confirmProps: { color: 'red' },
      onConfirm: () => remove.mutate(id),
    });

  const total = docs.data?.items.reduce((s, d) => s + d.chunks, 0) ?? 0;

  return (
    <Stack>
      <div>
        <Title order={2}>База знаний</Title>
        <Text c="dimmed" size="sm">
          Регламенты, инструкции и справочники, по которым ассистент ищет ответы (RAG).
          {!isAdmin && ' Добавлять и удалять документы может администратор.'}
        </Text>
      </div>
      <Grid>
        <Grid.Col span={{ base: 12, lg: isAdmin ? 8 : 12 }}>
          <Paper withBorder p="md">
            <Group justify="space-between" mb="xs">
              <Title order={5}>Документы</Title>
              {docs.data && (
                <Text size="xs" c="dimmed">
                  {docs.data.total} документов · {total} фрагментов
                </Text>
              )}
            </Group>
            {docs.isLoading && <Skeleton h={120} />}
            {docs.isError && <Alert color="red">{errorMessage(docs.error)}</Alert>}
            {docs.data?.items.length === 0 && <Text c="dimmed">База знаний пуста</Text>}
            {!!docs.data?.items.length && (
              <Table.ScrollContainer minWidth={560}>
                <Table striped highlightOnHover>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Название</Table.Th>
                      <Table.Th>Файл</Table.Th>
                      <Table.Th ta="right">Фрагменты</Table.Th>
                      <Table.Th>Статус</Table.Th>
                      <Table.Th>Добавлен</Table.Th>
                      {isAdmin && <Table.Th />}
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {docs.data.items.map((d) => (
                      <Table.Tr key={d.id}>
                        <Table.Td fw={500}>{d.title}</Table.Td>
                        <Table.Td>
                          <Text size="xs" ff="monospace">
                            {d.filename}
                          </Text>
                        </Table.Td>
                        <Table.Td ta="right">{d.chunks}</Table.Td>
                        <Table.Td>
                          <Tooltip label={d.error} disabled={!d.error}>
                            <Badge color={d.status === 'indexed' ? 'teal' : 'red'} variant="light">
                              {d.status === 'indexed' ? 'проиндексирован' : 'ошибка'}
                            </Badge>
                          </Tooltip>
                        </Table.Td>
                        <Table.Td>
                          <Text size="xs">{dayjs(d.created_at).format('DD.MM.YYYY HH:mm')}</Text>
                        </Table.Td>
                        {isAdmin && (
                          <Table.Td>
                            <ActionIcon
                              variant="subtle"
                              color="red"
                              onClick={() => confirmDelete(d.id, d.title)}
                              loading={remove.isPending && remove.variables === d.id}
                              aria-label="Удалить"
                            >
                              <IconTrash size={16} />
                            </ActionIcon>
                          </Table.Td>
                        )}
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            )}
          </Paper>
        </Grid.Col>
        {isAdmin && (
          <Grid.Col span={{ base: 12, lg: 4 }}>
            <UploadPanel />
          </Grid.Col>
        )}
      </Grid>
      <SearchPanel />
    </Stack>
  );
}
