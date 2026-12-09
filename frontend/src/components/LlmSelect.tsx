import { SegmentedControl, Tooltip } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/endpoints';
import type { LlmChoice } from '../api/types';

/** Переключатель «Авто / Основная / Запасная» (контракт, раздел 8). */
export function LlmSelect({ value, onChange, size = 'xs' }: { value: LlmChoice; onChange: (v: LlmChoice) => void; size?: string }) {
  const { data } = useQuery({ queryKey: ['llm-providers'], queryFn: api.llmProviders, staleTime: 300_000 });
  const p = Object.fromEntries((data?.items ?? []).map((x) => [x.id, x]));
  const label = (id: 'primary' | 'fallback', name: string) => (
    <Tooltip label={p[id] ? `${p[id].model}${p[id].available ? '' : ' — недоступна'}` : name}>
      <span>{name}</span>
    </Tooltip>
  );
  return (
    <SegmentedControl
      size={size}
      value={value}
      onChange={(v) => onChange(v as LlmChoice)}
      data={[
        { value: 'auto', label: <Tooltip label="Основная, при сбое — запасная"><span>Авто</span></Tooltip> },
        { value: 'primary', label: label('primary', 'Основная'), disabled: p.primary && !p.primary.available },
        { value: 'fallback', label: label('fallback', 'Запасная'), disabled: p.fallback && !p.fallback.available },
      ]}
    />
  );
}
