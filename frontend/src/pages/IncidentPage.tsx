import { Alert, Box, Button, Drawer, Group, Skeleton, Stack } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { IconHistory } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { errorMessage, fieldErrors } from '../api/client';
import { api } from '../api/endpoints';
import type { AnalyzeIncidentRequest } from '../api/types';
import { prefillFeatures } from '../components/features';
import { IncidentForm } from './incident/IncidentForm';
import { IncidentHistory } from './incident/IncidentHistory';
import { IncidentResult } from './incident/IncidentResult';

export function IncidentPage() {
  const { incidentId } = useParams();
  const [search] = useSearchParams();
  const parentId = incidentId ? null : search.get('parent');
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [historyOpen, history] = useDisclosure(false);
  useEffect(() => history.close(), [incidentId, parentId]); // eslint-disable-line react-hooks/exhaustive-deps

  const incident = useQuery({
    queryKey: ['incident', incidentId],
    queryFn: () => api.getIncident(incidentId!),
    enabled: !!incidentId,
    staleTime: Infinity, // инцидент после анализа неизменяем
  });
  const parent = useQuery({
    queryKey: ['incident', parentId],
    queryFn: () => api.getIncident(parentId!),
    enabled: !!parentId,
    staleTime: Infinity,
  });

  const analyze = useMutation({
    mutationFn: (req: AnalyzeIncidentRequest) => api.analyzeIncident(req),
    onMutate: () => setErrors({}),
    onSuccess: (r) => {
      qc.setQueryData(['incident', r.incident_id], r);
      qc.invalidateQueries({ queryKey: ['incidents'] });
      qc.invalidateQueries({ queryKey: ['chats'] });
      navigate(`/incident/${r.incident_id}`);
    },
    onError: (e) =>
      // loc "features.temperature_c" → поле формы "temperature_c"
      setErrors(Object.fromEntries(Object.entries(fieldErrors(e)).map(([k, v]) => [k.replace(/^features\./, ''), v]))),
  });

  let main;
  if (incidentId) {
    if (incident.isLoading) main = <Skeleton h={400} />;
    else if (incident.error) main = <Alert color="red">{errorMessage(incident.error)}</Alert>;
    else if (incident.data) main = <IncidentResult r={incident.data} />;
  } else if (parentId && parent.isLoading) {
    main = <Skeleton h={400} />;
  } else {
    main = (
      <Stack>
        {parent.error && <Alert color="red">Предыдущая версия не загружена: {errorMessage(parent.error)}</Alert>}
        <IncidentForm
          key={parentId ?? 'new'}
          parentId={parent.data ? parentId : null}
          parentVersion={parent.data?.version}
          initialFeatures={parent.data ? prefillFeatures(parent.data.features, parent.data.feature_sources) : undefined}
          busy={analyze.isPending}
          error={analyze.isError && !Object.keys(errors).length ? errorMessage(analyze.error) : null}
          fieldErrors={errors}
          onSubmit={(req) => analyze.mutate(req)}
        />
      </Stack>
    );
  }

  return (
    <Group align="flex-start" gap="md" wrap="nowrap">
      <Box w={260} visibleFrom="lg" style={{ position: 'sticky', top: 72, height: 'calc(100dvh - 90px)' }}>
        <IncidentHistory activeId={incidentId} />
      </Box>
      <Box flex={1} style={{ minWidth: 0 }}>
        <Button
          hiddenFrom="lg"
          variant="light"
          size="compact-sm"
          leftSection={<IconHistory size={16} />}
          onClick={history.open}
          mb="sm"
        >
          История анализов
        </Button>
        {main}
      </Box>
      <Drawer opened={historyOpen} onClose={history.close} title="Анализы инцидентов" size={300} hiddenFrom="lg">
        <Box h="calc(100dvh - 90px)">
          <IncidentHistory activeId={incidentId} />
        </Box>
      </Drawer>
    </Group>
  );
}
