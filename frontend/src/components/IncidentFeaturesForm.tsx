// Форма IncidentFeatures (api-contract §3). Все поля необязательные: пусто = null = «неизвестно».
// Используется в «Анализе инцидента» и при прямом запуске моделей 01 и 05.
import { Badge, Fieldset, Group, NumberInput, SegmentedControl, Select, SimpleGrid, Stack, Text, TextInput, Tooltip } from '@mantine/core';
import type { FeatureKey, FeatureSource, IncidentFeatures, Weather } from '../api/types';
import { BOOL_CONSEQ, BOOL_ROAD, NUM, WEATHER_LABELS, isoToLocalInput, localInputToIso, type NumField } from './features';
import { SOURCE_LABELS } from './labels';

function TriState({ value, onChange }: { value: boolean | null | undefined; onChange: (v: boolean | null) => void }) {
  return (
    <SegmentedControl
      size="xs"
      value={value == null ? 'null' : String(value)}
      onChange={(v) => onChange(v === 'null' ? null : v === 'true')}
      data={[
        { value: 'null', label: '—' },
        { value: 'true', label: 'Да' },
        { value: 'false', label: 'Нет' },
      ]}
    />
  );
}

interface Props {
  value: IncidentFeatures;
  onChange: (v: IncidentFeatures) => void;
  errors?: Record<string, string>;
  /** Подсветка, откуда взято значение (результат анализа). */
  sources?: Partial<Record<FeatureKey, FeatureSource>>;
  disabled?: boolean;
}

export function IncidentFeaturesForm({ value, onChange, errors = {}, sources, disabled }: Props) {
  const set = <K extends FeatureKey>(k: K, v: IncidentFeatures[K]) => onChange({ ...value, [k]: v });
  const src = (k: FeatureKey) => {
    const s = sources?.[k];
    return s ? (
      <Badge size="xs" variant="light" color={SOURCE_LABELS[s].color} ml={4}>
        {SOURCE_LABELS[s].label}
      </Badge>
    ) : null;
  };
  const label = (k: FeatureKey, text: string) => (
    <Group gap={0} component="span" wrap="nowrap">
      {text}
      {src(k)}
    </Group>
  );
  const num = (n: NumField) => (
    <NumberInput
      key={n.key}
      label={label(n.key, n.label)}
      value={(value[n.key] as number | null | undefined) ?? ''}
      onChange={(v) => set(n.key, (v === '' ? null : Number(v)) as never)}
      min={n.min}
      max={n.max}
      allowDecimal={!n.int}
      decimalScale={n.int ? 0 : 4}
      suffix={n.suffix}
      placeholder="неизвестно"
      error={errors[n.key]}
      disabled={disabled}
      size="xs"
    />
  );
  const bools = (list: [FeatureKey, string][]) =>
    list.map(([k, t]) => (
      <Group key={k} justify="space-between" wrap="nowrap" gap="xs">
        <Text size="sm" component="div">
          {t}
          {src(k)}
        </Text>
        <TriState value={value[k] as boolean | null} onChange={(v) => set(k, v as never)} />
      </Group>
    ));

  return (
    <Stack gap="sm">
      <Fieldset legend="Время и место" disabled={disabled}>
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
          <TextInput
            type="datetime-local"
            label={label('occurred_at', 'Дата и время')}
            value={isoToLocalInput(value.occurred_at)}
            onChange={(e) => set('occurred_at', localInputToIso(e.currentTarget.value))}
            description="Не указано — берётся момент запроса"
            error={errors.occurred_at}
            size="xs"
          />
          <TextInput
            label={label('state', 'Штат США')}
            description="Особенность датасета: CA, NY, TX…"
            value={value.state ?? ''}
            onChange={(e) => set('state', e.currentTarget.value.toUpperCase().slice(0, 2) || null)}
            placeholder="неизвестно"
            error={errors.state}
            size="xs"
          />
          {num(NUM.latitude)}
          {num(NUM.longitude)}
        </SimpleGrid>
      </Fieldset>

      <Fieldset legend="Погода" disabled={disabled}>
        <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs">
          <Select
            label={label('weather', 'Погода')}
            data={Object.entries(WEATHER_LABELS).map(([v, l]) => ({ value: v, label: l }))}
            value={value.weather ?? null}
            onChange={(v) => set('weather', (v as Weather) ?? null)}
            placeholder="неизвестно"
            clearable
            error={errors.weather}
            size="xs"
          />
          {num(NUM.temperature_c)}
          {num(NUM.humidity_pct)}
          {num(NUM.visibility_km)}
          {num(NUM.wind_speed_kmh)}
          {num(NUM.precipitation_mm)}
        </SimpleGrid>
        <Group justify="space-between" mt="xs" wrap="nowrap">
          <Tooltip label="Если не указано — вычисляется по времени и координатам">
            <Text size="sm" component="div">
              Светлое время суток
              {src('is_daylight')}
            </Text>
          </Tooltip>
          <TriState value={value.is_daylight} onChange={(v) => set('is_daylight', v)} />
        </Group>
      </Fieldset>

      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="sm">
        <Fieldset legend="Дорожная инфраструктура" disabled={disabled}>
          <Stack gap={6}>{bools(BOOL_ROAD)}</Stack>
        </Fieldset>
        <Fieldset legend="Последствия" disabled={disabled}>
          <Stack gap={6}>
            {num(NUM.vehicles_involved)}
            {bools(BOOL_CONSEQ)}
          </Stack>
        </Fieldset>
      </SimpleGrid>
    </Stack>
  );
}
