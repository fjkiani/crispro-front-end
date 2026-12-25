import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  buildAyeshaTherapyFitBundleUrl,
  getAyeshaTherapyFitScenariosUrl,
  mergeTherapyFitBundleWithScenarios,
} from '../utils/ayeshaApi';
import {
  storageKeyForBundle,
  readPersistedBundle,
  writePersistedBundle,
} from '../utils/ayeshaBundleSessionPersistence';

const TB_BUNDLE_STORAGE_PREFIX = 'tumor_board_bundle_v1:';

const getAuthToken = () => {
  const t = localStorage.getItem('supabase_auth_token');
  if (t && t !== 'null' && t !== 'undefined') return t;
  return null;
};

import { buildTherapyFitLocalRequestBody } from '../lib/ayeshaLocalPatientOverrides';

async function fetchTumorBoardBundle({
  level = 'l1',
  scenarioId = null,
  l3ScenarioId = null,
  includeSyntheticLethality = true,
  ctdnaStatusOverride = null,
  efficacyMode = 'fast', // aligned with Phase 3 Treatment Fit
} = {}) {
  const token = getAuthToken();
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  // Read locally-stored patient data and attach to request body.
  // Backend expects these in tumor_context_additions or directly in the body.
  // Fields are optional — only attach when present to avoid polluting baseline.
  const { body } = buildTherapyFitLocalRequestBody();

  const [bundleRes, scenariosRes] = await Promise.all([
    fetch(buildAyeshaTherapyFitBundleUrl({
      level,
      scenarioId,
      l3ScenarioId,
      includeSyntheticLethality,
      ctdnaStatusOverride,
      efficacyMode,
    }), {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    }),
    fetch(getAyeshaTherapyFitScenariosUrl(), { headers }),
  ]);

  if (!bundleRes.ok) {
    const txt = await bundleRes.text().catch(() => '');
    throw new Error(`Failed to load tumor board bundle: ${bundleRes.status} ${bundleRes.statusText}${txt ? ` — ${txt}` : ''}`);
  }
  if (!scenariosRes.ok) {
    const txt = await scenariosRes.text().catch(() => '');
    throw new Error(`Failed to load therapy-fit scenarios: ${scenariosRes.status} ${scenariosRes.statusText}${txt ? ` — ${txt}` : ''}`);
  }

  const bundleJson = await bundleRes.json();
  const scenariosJson = await scenariosRes.json();
  return mergeTherapyFitBundleWithScenarios(bundleJson, scenariosJson);
}

export function useTumorBoardBundle(
  {
    level = 'l1',
    scenarioId = null,
    l3ScenarioId = null,
    includeSyntheticLethality = true,
    ctdnaStatusOverride = null,
    efficacyMode = 'fast',
  } = {},
  options = {}
) {
  const queryKeyPayload = {
    level,
    scenarioId,
    l3ScenarioId,
    includeSyntheticLethality,
    ctdnaStatusOverride,
    efficacyMode,
  };

  const persistKey = useMemo(
    () => storageKeyForBundle(TB_BUNDLE_STORAGE_PREFIX, queryKeyPayload),
    [
      level,
      scenarioId,
      l3ScenarioId,
      includeSyntheticLethality,
      ctdnaStatusOverride,
      efficacyMode,
    ]
  );

  const persisted = useMemo(() => readPersistedBundle(persistKey), [persistKey]);

  return useQuery({
    queryKey: ['tumor-board-bundle', queryKeyPayload],
    queryFn: async () => {
      const data = await fetchTumorBoardBundle({
        level,
        scenarioId,
        l3ScenarioId,
        includeSyntheticLethality,
        ctdnaStatusOverride,
        efficacyMode,
      });
      writePersistedBundle(persistKey, data);
      return data;
    },
    // Instant paint when returning to Tumor Board / Therapy Fit in the same session
    initialData: persisted?.data,
    initialDataUpdatedAt: persisted?.updatedAt,
    // Prefer long warm cache: app default is 5m stale / 10m cache; tumor board is heavy
    staleTime: 5 * 60 * 1000,
    cacheTime: 15 * 60 * 1000,
    keepPreviousData: true,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: 1,
    ...options,
  });
}

