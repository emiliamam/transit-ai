import {
  ActionIcon,
  Alert,
  Anchor,
  Box,
  Button,
  CloseButton,
  Collapse,
  Group,
  Loader,
  Paper,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  Textarea,
  Title,
  Tooltip,
  UnstyledButton,
} from '@mantine/core';
import { Dropzone } from '@mantine/dropzone';
import { useDisclosure } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import { IconChevronDown, IconChevronUp, IconMicrophone, IconPhoto, IconPlayerStopFilled, IconSparkles } from '@tabler/icons-react';
import { useState } from 'react';
import { errorMessage } from '../../api/client';
import { api } from '../../api/endpoints';
import { FILE_RULES, checkFile } from '../../api/files';
import type { AnalyzeIncidentRequest, FileRef, IncidentFeatures, LlmChoice } from '../../api/types';
import { AuthImage } from '../../components/AuthImage';
import { compactFeatures, validateFeatures } from '../../components/features';
import { IncidentFeaturesForm } from '../../components/IncidentFeaturesForm';
import { LlmSelect } from '../../components/LlmSelect';
import { useElapsed } from '../../hooks/useElapsed';
import { useSpeechRecognition } from '../../hooks/useSpeech';

const MAX_PHOTOS = 5;

const EXAMPLE =
  'Ночью на трассе фура столкнулась с легковушкой, гололёд, есть пострадавшие. Две полосы перекрыты.';

interface Props {
  parentId?: string | null;
  parentVersion?: number;
  initialFeatures?: IncidentFeatures;
  busy: boolean;
  error: string | null;
  fieldErrors: Record<string, string>;
  onSubmit: (req: AnalyzeIncidentRequest) => void;
}

export function IncidentForm({ parentId, parentVersion, initialFeatures, busy, error, fieldErrors, onSubmit }: Props) {
  const [description, setDescription] = useState('');
  const [features, setFeatures] = useState<IncidentFeatures>(initialFeatures ?? {});
  const [photos, setPhotos] = useState<FileRef[]>([]);
  const [uploading, setUploading] = useState(0);
  const [extract, setExtract] = useState(true);
  const [enrich, setEnrich] = useState(true);
  const [llm, setLlm] = useState<LlmChoice>('auto');
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const [formOpen, form] = useDisclosure(!!initialFeatures && Object.keys(initialFeatures).length > 0);
  const elapsed = useElapsed(busy);
  const speech = useSpeechRecognition((t) => setDescription((p) => (p ? p.trimEnd() + ' ' : '') + t));

  const upload = async (files: File[]) => {
    for (const f of files.slice(0, MAX_PHOTOS - photos.length)) {
      const problem = checkFile(f, 'image');
      if (problem) {
        notifications.show({ color: 'red', message: problem });
        continue;
      }
      setUploading((n) => n + 1);
      try {
        const ref = await api.uploadFile(f, 'image');
        setPhotos((p) => [...p, ref]);
      } catch (e) {
        notifications.show({ color: 'red', title: 'Фото не загружено', message: errorMessage(e) });
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const filled = compactFeatures(features);
  const hasInput = description.trim().length > 0 || Object.keys(filled).length > 0 || photos.length > 0;
  const hasCoords = features.latitude != null && features.longitude != null;

  const submit = () => {
    const e = validateFeatures(features);
    setLocalErrors(e);
    if (Object.keys(e).length) {
      form.open();
      return;
    }
    if (speech.listening) speech.stop();
    onSubmit({
      description: description.trim() || undefined,
      features: Object.keys(filled).length ? filled : undefined,
      image_file_ids: photos.length ? photos.map((p) => p.id) : undefined,
      extract_features: extract,
      enrich_weather: enrich,
      parent_incident_id: parentId ?? null,
      llm,
    });
  };

  const errors = { ...fieldErrors, ...localErrors };
  const featureErrorCount = Object.keys(errors).length;

  return (
    <Stack>
      <div>
        <Title order={2}>{parentId ? `Повторный анализ (версия ${(parentVersion ?? 1) + 1})` : 'Анализ инцидента'}</Title>
        <Text c="dimmed" size="sm">
          Опишите происшествие, приложите фото и/или заполните известные признаки. Ассистент запустит ML-модели, найдёт
          регламент и составит отчёт. Нужно хотя бы что-то одно.
        </Text>
      </div>

      {parentId && (
        <Alert color="blue" variant="light">
          Форма заполнена признаками из предыдущей версии (введёнными вручную и извлечёнными из текста). Погода и время
          суток будут пересчитаны. Описание и фото добавьте заново, если они нужны.
        </Alert>
      )}

      <Paper withBorder p="md">
        <Stack gap="sm">
          <Textarea
            label="Описание происшествия"
            placeholder={speech.listening ? 'Говорите…' : EXAMPLE}
            autosize
            minRows={3}
            maxRows={10}
            value={speech.interim ? `${description} ${speech.interim}` : description}
            onChange={(e) => setDescription(e.currentTarget.value)}
            maxLength={4000}
            rightSection={
              speech.supported && (
                <Tooltip label={speech.listening ? 'Остановить запись' : 'Надиктовать'}>
                  <ActionIcon
                    variant={speech.listening ? 'filled' : 'subtle'}
                    color={speech.listening ? 'red' : 'gray'}
                    onClick={speech.listening ? speech.stop : speech.start}
                    aria-label="Голосовой ввод"
                  >
                    {speech.listening ? <IconPlayerStopFilled size={16} /> : <IconMicrophone size={18} />}
                  </ActionIcon>
                </Tooltip>
              )
            }
            rightSectionProps={{ style: { alignItems: 'flex-start', paddingTop: 6 } }}
          />
          {!description && (
            <Anchor component="button" type="button" size="xs" c="dimmed" onClick={() => setDescription(EXAMPLE)} w="fit-content">
              Подставить пример
            </Anchor>
          )}
          {speech.error && (
            <Text size="xs" c="red">
              {speech.error}
            </Text>
          )}

          <div>
            <Text size="sm" fw={500} mb={4}>
              Фото с места происшествия{' '}
              <Text span size="xs" c="dimmed">
                — модель 03 определит повреждения по каждому фото (до {MAX_PHOTOS})
              </Text>
            </Text>
            <Group align="stretch" gap="xs">
              {photos.map((p) => (
                <Box key={p.id} pos="relative">
                  <AuthImage fileId={p.id} w={120} h={90} radius="sm" fit="cover" alt={p.filename} />
                  <CloseButton
                    size="sm"
                    pos="absolute"
                    top={2}
                    right={2}
                    bg="white"
                    onClick={() => setPhotos((x) => x.filter((y) => y.id !== p.id))}
                    aria-label="Убрать фото"
                  />
                </Box>
              ))}
              {photos.length < MAX_PHOTOS && (
                <Dropzone
                  onDrop={upload}
                  onReject={() => notifications.show({ color: 'red', message: 'Нужны фото JPG или PNG до 10 МБ' })}
                  accept={['image/jpeg', 'image/png']}
                  maxSize={FILE_RULES.image.maxMb * 1024 * 1024}
                  w={photos.length ? 120 : 260}
                  h={90}
                  p={4}
                >
                  <Stack align="center" justify="center" h={80} gap={2} style={{ pointerEvents: 'none' }}>
                    {uploading > 0 ? <Loader size="sm" /> : <IconPhoto size={24} stroke={1.5} />}
                    <Text size="xs" c="dimmed" ta="center">
                      {photos.length ? 'ещё фото' : 'Перетащите фото или нажмите'}
                    </Text>
                  </Stack>
                </Dropzone>
              )}
            </Group>
          </div>

          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
            <Switch
              checked={extract}
              onChange={(e) => setExtract(e.currentTarget.checked)}
              label="Извлечь признаки из описания"
              description="LLM дополнит пустые поля формы по тексту"
              disabled={!description.trim()}
            />
            <Switch
              checked={enrich}
              onChange={(e) => setEnrich(e.currentTarget.checked)}
              label="Подтянуть погоду (Open-Meteo)"
              description={hasCoords ? 'Недостающая погода — по координатам и времени' : 'Работает, если указаны широта и долгота'}
            />
          </SimpleGrid>
        </Stack>
      </Paper>

      <Paper withBorder p="md">
        <UnstyledButton onClick={form.toggle} aria-expanded={formOpen} w="100%">
          <Group justify="space-between" wrap="nowrap">
          <div>
            <Text fw={600}>Известные признаки</Text>
            <Text size="xs" c="dimmed">
              Заполнено: {Object.keys(filled).length} из 21. Пустые поля — «неизвестно», модель их не выдумывает.
              {featureErrorCount > 0 && (
                <Text span c="red">
                  {' '}
                  Ошибок: {featureErrorCount}
                </Text>
              )}
            </Text>
          </div>
            {formOpen ? <IconChevronUp size={18} /> : <IconChevronDown size={18} />}
          </Group>
        </UnstyledButton>
        <Collapse in={formOpen}>
          <Box mt="sm">
            <IncidentFeaturesForm value={features} onChange={setFeatures} errors={errors} />
          </Box>
        </Collapse>
      </Paper>

      {error && (
        <Alert color="red" title="Анализ не выполнен">
          {error}
        </Alert>
      )}

      <Group justify="space-between">
        <Group gap="xs">
          <Text size="sm" c="dimmed">
            LLM:
          </Text>
          <LlmSelect value={llm} onChange={setLlm} />
        </Group>
        <Group gap="sm">
          {busy && (
            <Text size="sm" c="dimmed">
              Модели, база знаний и LLM работают… {elapsed} с
            </Text>
          )}
          <Button
            size="md"
            leftSection={<IconSparkles size={18} />}
            onClick={submit}
            loading={busy}
            disabled={!hasInput || uploading > 0}
          >
            Проанализировать
          </Button>
        </Group>
      </Group>
    </Stack>
  );
}
