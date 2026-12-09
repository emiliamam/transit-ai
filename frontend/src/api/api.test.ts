import { setupServer } from 'msw/node';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { handlers } from '../mocks/handlers';
import { ApiError, tokenStore } from './client';
import { api } from './endpoints';

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

describe('API-клиент на mock-backend', () => {
  it('неверный пароль → ApiError 401', async () => {
    await expect(api.login({ username: 'ivanov', password: 'nope' })).rejects.toMatchObject({ status: 401, code: 'unauthorized' });
  });

  it('сценарий чата: вход → чат → сообщение → экспорт → очистка', async () => {
    const r = await api.login({ username: 'ivanov', password: 'secret123' });
    tokenStore.set(r.access_token);
    expect((await api.me()).username).toBe('ivanov');

    const chat = await api.createChat();
    const resp = await api.sendMessage(chat.id, { content: 'Две машины столкнулись, есть пострадавший', llm: 'auto' });
    expect(resp.assistant_message.ml_results?.some((m) => m.model_id === 'accident_severity' && m.mock)).toBe(true);
    expect(resp.assistant_message.sources?.length).toBeGreaterThan(0);

    const detail = await api.getChat(chat.id);
    expect(detail.messages).toHaveLength(2);
    expect(detail.title).toContain('Две машины');

    await api.clearChat(chat.id);
    expect((await api.getChat(chat.id)).messages).toHaveLength(0);
  });

  it('#error → 502 llm_unavailable, #skip → модели skipped', async () => {
    const chat = await api.createChat();
    const e = await api.sendMessage(chat.id, { content: 'тест #error' }).catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.code).toBe('llm_unavailable');
    const s = await api.sendMessage(chat.id, { content: 'тест #skip' });
    expect(s.assistant_message.ml_results?.every((m) => m.status === 'skipped')).toBe(true);
  });

  it('анализ инцидента создаёт чат mode=incident и версию 2 при повторе', async () => {
    const a = await api.analyzeIncident({ description: 'Гололёд, фура столкнулась, есть пострадавшие', extract_features: true });
    expect(a.feature_sources.weather).toBe('text');
    expect((await api.getChat(a.chat_id)).mode).toBe('incident');
    const b = await api.analyzeIncident({ description: 'уточнение', parent_incident_id: a.incident_id });
    expect(b.version).toBe(2);
  });

  it('диспетчеру админка запрещена (403)', async () => {
    await expect(api.stats()).rejects.toMatchObject({ status: 403 });
  });
});

describe('422 → ошибки полей', () => {
  it('регистрация с коротким паролем даёт fieldErrors.password', async () => {
    const { fieldErrors } = await import('./client');
    const e = await api.register({ username: 'petrov', password: '123' }).catch((x) => x);
    expect(fieldErrors(e)).toEqual({ password: 'Пароль не короче 6 символов' });
  });
});
