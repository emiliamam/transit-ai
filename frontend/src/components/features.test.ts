import { describe, expect, it } from 'vitest';
import { compactFeatures, isoToLocalInput, localInputToIso, validateFeatures } from './features';

describe('IncidentFeatures на клиенте', () => {
  it('время из формы уходит в ISO со смещением и возвращается обратно', () => {
    const iso = localInputToIso('2026-12-09T14:30')!;
    expect(iso).toMatch(/^2026-12-09T14:30:00[+-]\d{2}:\d{2}$/);
    expect(isoToLocalInput(iso)).toBe('2026-12-09T14:30');
    expect(localInputToIso('')).toBeNull();
  });

  it('проверки повторяют диапазоны контракта', () => {
    expect(validateFeatures({ temperature_c: 61 })).toHaveProperty('temperature_c');
    expect(validateFeatures({ latitude: 40 })).toHaveProperty('longitude');
    expect(validateFeatures({ state: 'ca' })).toHaveProperty('state');
    expect(validateFeatures({ latitude: 40, longitude: -74, state: 'NY', vehicles_involved: 2 })).toEqual({});
  });

  it('пустые поля не отправляются', () => {
    expect(compactFeatures({ weather: null, injuries: false, temperature_c: 0 })).toEqual({ injuries: false, temperature_c: 0 });
  });
});

describe('предзаполнение повторного анализа', () => {
  it('переносит form и text, пропускает computed и external', async () => {
    const { prefillFeatures } = await import('./features');
    const r = prefillFeatures(
      { state: 'TX', weather: 'ice', occurred_at: '2026-12-09T10:00:00Z', temperature_c: -3, is_daylight: false, junction: null },
      { state: 'form', weather: 'text', occurred_at: 'computed', temperature_c: 'external', is_daylight: 'computed' },
    );
    expect(r).toEqual({ state: 'TX', weather: 'ice' });
  });
});
