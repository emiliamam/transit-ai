import { ActionIcon, Badge, CloseButton, FileButton, Group, Loader, Paper, Text, Textarea, Tooltip } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconFileSpreadsheet, IconMicrophone, IconPaperclip, IconPhoto, IconPlayerStopFilled, IconSend } from '@tabler/icons-react';
import { useState } from 'react';
import { errorMessage } from '../../api/client';
import { api } from '../../api/endpoints';
import { acceptFor, checkFile, purposeFor } from '../../api/files';
import type { FileRef, LlmChoice } from '../../api/types';
import { LlmSelect } from '../../components/LlmSelect';
import { useSpeechRecognition } from '../../hooks/useSpeech';

const MAX = 4000;

interface Props {
  busy: boolean;
  onSend: (content: string, attachments: FileRef[], llm: LlmChoice) => void;
}

export function Composer({ busy, onSend }: Props) {
  const [text, setText] = useState('');
  const [files, setFiles] = useState<FileRef[]>([]);
  const [uploading, setUploading] = useState(0);
  const [llm, setLlm] = useState<LlmChoice>('auto');
  const speech = useSpeechRecognition((t) => setText((prev) => (prev ? prev.trimEnd() + ' ' : '') + t));

  const upload = async (list: File[]) => {
    for (const f of list) {
      const purpose = purposeFor(f, ['image', 'table']);
      const problem = purpose ? checkFile(f, purpose) : `«${f.name}»: прикрепить можно фото (.jpg, .png) или таблицу (.csv, .xlsx)`;
      if (problem) {
        notifications.show({ color: 'red', message: problem });
        continue;
      }
      setUploading((n) => n + 1);
      try {
        const ref = await api.uploadFile(f, purpose!);
        setFiles((prev) => [...prev, ref]);
      } catch (e) {
        notifications.show({ color: 'red', title: 'Файл не загружен', message: errorMessage(e) });
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const trimmed = text.trim();
  const canSend = !busy && uploading === 0 && trimmed.length > 0 && trimmed.length <= MAX;

  const send = () => {
    if (!canSend) return;
    if (speech.listening) speech.stop();
    onSend(trimmed, files, llm);
    setText('');
    setFiles([]);
  };

  return (
    <Paper withBorder p="xs" radius="lg" shadow="xs">
      {(files.length > 0 || uploading > 0) && (
        <Group gap={6} mb={6}>
          {files.map((f) => (
            <Badge
              key={f.id}
              variant="light"
              size="lg"
              leftSection={f.purpose === 'image' ? <IconPhoto size={14} /> : <IconFileSpreadsheet size={14} />}
              rightSection={<CloseButton size="xs" onClick={() => setFiles((p) => p.filter((x) => x.id !== f.id))} />}
              tt="none"
            >
              {f.filename}
            </Badge>
          ))}
          {uploading > 0 && <Loader size="xs" />}
        </Group>
      )}
      <Textarea
        variant="unstyled"
        autosize
        minRows={1}
        maxRows={8}
        placeholder={
          speech.listening ? 'Говорите…' : 'Опишите ситуацию или задайте вопрос. Enter — отправить, Shift+Enter — новая строка'
        }
        value={speech.interim ? `${text} ${speech.interim}` : text}
        onChange={(e) => setText(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            send();
          }
        }}
        px={6}
      />
      <Group justify="space-between" mt={4}>
        <Group gap={6}>
          <FileButton onChange={(f) => f && upload(f)} accept={acceptFor(['image', 'table'])} multiple>
            {(props) => (
              <Tooltip label="Прикрепить фото или таблицу (CSV/XLSX)">
                <ActionIcon {...props} variant="subtle" color="gray" size="lg" aria-label="Прикрепить файл">
                  <IconPaperclip size={20} />
                </ActionIcon>
              </Tooltip>
            )}
          </FileButton>
          {speech.supported && (
            <Tooltip label={speech.listening ? 'Остановить запись' : 'Голосовой ввод'}>
              <ActionIcon
                variant={speech.listening ? 'filled' : 'subtle'}
                color={speech.listening ? 'red' : 'gray'}
                size="lg"
                onClick={speech.listening ? speech.stop : speech.start}
                aria-label="Голосовой ввод"
              >
                {speech.listening ? <IconPlayerStopFilled size={18} /> : <IconMicrophone size={20} />}
              </ActionIcon>
            </Tooltip>
          )}
          <LlmSelect value={llm} onChange={setLlm} />
          {speech.error && (
            <Text size="xs" c="red">
              {speech.error}
            </Text>
          )}
        </Group>
        <Group gap="xs">
          <Text size="xs" c={trimmed.length > MAX ? 'red' : 'dimmed'}>
            {trimmed.length}/{MAX}
          </Text>
          <ActionIcon size="lg" radius="xl" onClick={send} disabled={!canSend} loading={busy} aria-label="Отправить">
            <IconSend size={18} />
          </ActionIcon>
        </Group>
      </Group>
    </Paper>
  );
}
