import { AppShell, Badge, Burger, Group, NavLink, Text, Tooltip, UnstyledButton } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconAlertTriangle,
  IconBooks,
  IconBrain,
  IconChartDots3,
  IconLogout,
  IconMessageChatbot,
  IconSettings,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { NavLink as RouterLink, Outlet, useLocation } from 'react-router-dom';
import { api } from '../api/endpoints';
import { useAuth } from '../auth/AuthContext';

const NAV = [
  { to: '/chat', label: 'Ассистент', icon: IconMessageChatbot },
  { to: '/incident', label: 'Анализ инцидента', icon: IconAlertTriangle },
  { to: '/models', label: 'ML-модели', icon: IconBrain },
  { to: '/kb', label: 'База знаний', icon: IconBooks },
  { to: '/analytics', label: 'Аналитика', icon: IconChartDots3 },
];

function HealthBadge() {
  const { data, isError } = useQuery({ queryKey: ['health'], queryFn: api.health, refetchInterval: 60_000 });
  if (isError) return <Badge color="red">backend недоступен</Badge>;
  if (!data) return null;
  const mock = data.mock.llm || data.mock.ml;
  return (
    <Group gap={6} wrap="nowrap">
      {mock && (
        <Tooltip label="Ответы фиктивные: включён mock-режим">
          <Badge color="orange" variant="filled">
            MOCK
          </Badge>
        </Tooltip>
      )}
      <Tooltip label={`LLM: основная ${data.llm.primary ? '✓' : '✗'}, запасная ${data.llm.fallback ? '✓' : '✗'}`}>
        <Badge color={data.llm.primary || data.llm.fallback ? 'teal' : 'red'} variant="light" visibleFrom="sm">
          LLM
        </Badge>
      </Tooltip>
      <Tooltip label={`База знаний: ${data.kb.documents} документов, ${data.kb.chunks} фрагментов`}>
        <Badge variant="light" visibleFrom="sm">
          KB {data.kb.documents}
        </Badge>
      </Tooltip>
    </Group>
  );
}

export function Layout() {
  const [opened, { toggle, close }] = useDisclosure();
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const nav = user?.role === 'admin' ? [...NAV, { to: '/admin', label: 'Администрирование', icon: IconSettings }] : NAV;

  return (
    <AppShell header={{ height: 56 }} navbar={{ width: 230, breakpoint: 'sm', collapsed: { mobile: !opened } }} padding="md">
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group gap="xs" wrap="nowrap">
            <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm" />
            <Text fw={800} size="lg" c="indigo">
              TransitAI
            </Text>
            <Text size="sm" c="dimmed" visibleFrom="md">
              ассистент диспетчера
            </Text>
          </Group>
          <Group gap="md" wrap="nowrap">
            <HealthBadge />
            <Text size="sm" component="div" visibleFrom="sm">
              {user?.full_name || user?.username}
              {user?.role === 'admin' && (
                <Badge ml={6} size="xs" color="grape">
                  admin
                </Badge>
              )}
            </Text>
            <Tooltip label="Выйти">
              <UnstyledButton onClick={logout} aria-label="Выйти">
                <IconLogout size={20} />
              </UnstyledButton>
            </Tooltip>
          </Group>
        </Group>
      </AppShell.Header>
      <AppShell.Navbar p="xs">
        {nav.map((n) => (
          <NavLink
            key={n.to}
            component={RouterLink}
            to={n.to}
            label={n.label}
            leftSection={<n.icon size={18} />}
            active={pathname.startsWith(n.to)}
            onClick={close}
          />
        ))}
      </AppShell.Navbar>
      <AppShell.Main h="100dvh">
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
}
