import { Alert, Anchor, Button, Center, Paper, PasswordInput, Stack, Text, TextInput, Title } from '@mantine/core';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { errorMessage, fieldErrors } from '../api/client';
import { api } from '../api/endpoints';
import { useAuth } from '../auth/AuthContext';

export function LoginPage() {
  const { user, login } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const form = useForm({
    initialValues: { username: '', password: '', full_name: '' },
    validate: {
      username: (v) => (/^[a-zA-Z0-9_]{3,32}$/.test(v) ? null : '3–32 символа: латиница, цифры, _'),
      password: (v) => (v.length >= 6 ? null : 'Не короче 6 символов'),
    },
  });

  if (user) return <Navigate to="/chat" replace />;

  const submit = form.onSubmit(async (v) => {
    setError(null);
    setBusy(true);
    try {
      if (mode === 'register') {
        await api.register({ username: v.username, password: v.password, full_name: v.full_name || undefined });
        notifications.show({ color: 'teal', message: 'Аккаунт создан' });
      }
      await login(v.username, v.password);
    } catch (e) {
      const fe = fieldErrors(e);
      if (Object.keys(fe).length) form.setErrors(fe);
      else setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  });

  return (
    <Center h="100dvh" bg="gray.0">
      <Paper withBorder shadow="sm" p="xl" w={380}>
        <form onSubmit={submit}>
          <Stack>
            <div>
              <Title order={2} c="indigo">
                TransitAI
              </Title>
              <Text c="dimmed" size="sm">
                Ассистент диспетчера транспортной службы
              </Text>
            </div>
            {error && <Alert color="red">{error}</Alert>}
            <TextInput label="Логин" autoComplete="username" {...form.getInputProps('username')} />
            {mode === 'register' && <TextInput label="ФИО (необязательно)" {...form.getInputProps('full_name')} />}
            <PasswordInput
              label="Пароль"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              {...form.getInputProps('password')}
            />
            <Button type="submit" loading={busy}>
              {mode === 'login' ? 'Войти' : 'Зарегистрироваться'}
            </Button>
            <Text size="sm" ta="center">
              {mode === 'login' ? 'Нет аккаунта? ' : 'Уже есть аккаунт? '}
              <Anchor component="button" type="button" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
                {mode === 'login' ? 'Регистрация' : 'Войти'}
              </Anchor>
            </Text>
            {import.meta.env.VITE_USE_MOCKS === 'true' && (
              <Text size="xs" c="dimmed" ta="center">
                Mock: admin / admin123 или ivanov / secret123
              </Text>
            )}
          </Stack>
        </form>
      </Paper>
    </Center>
  );
}
