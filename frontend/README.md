# TransitAI — frontend

SPA ассистента диспетчера: React 19 + TypeScript + Vite + Mantine + TanStack Query.
Задачи, запуск и порядок работы — [docs/frontend-tasks.md](../docs/frontend-tasks.md). Контракт — [docs/api-contract.md](../docs/api-contract.md).

```
npm i && npm run dev   # http://localhost:3000 на моках MSW
npm test               # сценарии API-клиента на моках
npm run lint && npm run build
```

Структура `src/`: `api/` (типы по контракту, клиент, эндпоинты), `mocks/` (MSW), `auth/`, `components/` (общие карточки ML, источники RAG, трасса агентов), `hooks/` (голос), `pages/`.
