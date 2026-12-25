import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import DoorStateBlacklistPanel from './DoorStateBlacklistPanel';
import {
  formatReceiptEntries,
  ReceiptStrip,
  TierCompletenessChips,
} from './TherapyFitV4ReceiptStrip';
import {
  buildTherapyFitV4Request,
  fetchPatientChart,
  scoreTherapyFitV4,
  TERMINAL_U1_ARCHETYPE_PRESETS,
} from '../../lib/patientApi';
import TherapyFitPartitionedDrugPanels from './TherapyFitPartitionedDrugPanels';
import { resolveTherapyFitDrugPartition } from '../../lib/therapyFitDrugPartition';

export { formatReceiptEntries };

/**
 * Calls POST /api/v1/therapy-fit/score for the selected patient and renders the response
 * through DoorStateBlacklistPanel. No client-side scores are ever generated.
 * `onChart` lets the parent reuse the loaded chart (e.g. for trial matching).
 * `onResponse` / `onV4Loaded` fire with the TherapyFitV4Response (or null on patient change / failure).
 */
export default function TherapyFitV4Section({ patientId, onChart, onResponse, onV4Loaded }) {
  const [state, setState] = useState({ loading: false, error: null, warning: null, response: null, request: null });
  const [archetypeId, setArchetypeId] = useState(null);
  const onChartRef = useRef(onChart);
  const onResponseRef = useRef(onResponse);
  const onV4LoadedRef = useRef(onV4Loaded);
  onChartRef.current = onChart;
  onResponseRef.current = onResponse;
  onV4LoadedRef.current = onV4Loaded;

  const emit = useCallback((data) => {
    onResponseRef.current?.(data);
    onV4LoadedRef.current?.(data);
  }, []);

  const scoreRequest = useCallback(async (request, warning = null) => {
    try {
      const rawResponse = await scoreTherapyFitV4(request);
      const reqMuts = Array.isArray(request?.tier1_dna?.mutations)
        ? request.tier1_dna.mutations
        : null;
      const response =
        rawResponse && typeof rawResponse === 'object' && reqMuts
          ? { ...rawResponse, _request_mutations: reqMuts }
          : rawResponse;
      emit(response);
      setState({ loading: false, error: null, warning, response, request });
    } catch (e) {
      emit(null);
      setState({ loading: false, error: e.message, warning, response: null, request });
    }
  }, [emit]);

  const run = useCallback(async () => {
    if (!patientId) return;
    setArchetypeId(null);
    emit(null);
    setState({ loading: true, error: null, warning: null, response: null, request: null });
    let chart = null;
    let warning = null;
    try {
      chart = await fetchPatientChart(patientId);
      onChartRef.current?.(chart);
    } catch (e) {
      warning = `Chart unavailable (${e.message}); scoring by patient_id only.`;
      onChartRef.current?.(null);
    }
    const request = chart
      ? buildTherapyFitV4Request(chart, patientId)
      : {
          patient_id: patientId,
          cancer_type: 'hgsoc',
          stage: 'unknown',
          tier1_dna: { mutations: [], hrd_score: null, tmb_score: null, msi_status: 'Unknown' },
          tier2_rna: {},
          tier3_kinetics: { kelim_k: null },
        };
    await scoreRequest(request, warning);
  }, [patientId, emit, scoreRequest]);

  const runArchetype = useCallback(async (id) => {
    const preset = TERMINAL_U1_ARCHETYPE_PRESETS[id];
    if (!preset) return;
    setArchetypeId(id);
    emit(null);
    setState({ loading: true, error: null, warning: null, response: null, request: null });
    const request = {
      patient_id: patientId || `archetype-${id}`,
      cancer_type: preset.cancer_type,
      stage: preset.stage,
      tier1_dna: { ...(preset.tier1_dna || {}) },
      tier2_rna: preset.tier2_rna == null ? {} : { ...preset.tier2_rna },
      tier3_kinetics:
        preset.tier3_kinetics == null
          ? { kelim_k: null }
          : { ...preset.tier3_kinetics },
    };
    await scoreRequest(request, `Archetype simulation: ${preset.label}`);
  }, [patientId, emit, scoreRequest]);

  useEffect(() => {
    run();
  }, [run]);

  const { loading, error, warning, response } = state;
  const archetypeKeys = ['ak_real_baseline', '1a', '1b', '2a', '2b', '3', '4'].filter(
    (id) => TERMINAL_U1_ARCHETYPE_PRESETS[id],
  );

  return (
    <Box>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
        <Typography variant="h6" sx={{ color: '#e2e8f0', fontWeight: 700 }}>
          Therapy Fit v4 score
        </Typography>
        <Button size="small" variant="outlined" onClick={run} disabled={loading}>
          {loading ? 'Scoring…' : 'Re-run'}
        </Button>
      </Stack>

      <Box data-testid="terminal-u1-archetype-selector" sx={{ mb: 1.5 }}>
        <Typography variant="caption" sx={{ color: '#94a3b8', display: 'block', mb: 0.75 }}>
          TERMINAL U1 archetype simulation (optional)
        </Typography>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={archetypeId}
          onChange={(_, v) => {
            if (v == null) {
              run();
              return;
            }
            runArchetype(v);
          }}
          aria-label="TERMINAL U1 archetype"
          sx={{
            flexWrap: 'wrap',
            '& .MuiToggleButton-root': {
              color: '#cbd5e1',
              borderColor: '#334155',
              textTransform: 'none',
              px: 1.25,
            },
          }}
        >
          {archetypeKeys.map((id) => (
            <ToggleButton key={id} value={id} aria-label={TERMINAL_U1_ARCHETYPE_PRESETS[id].label}>
              {id}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        {archetypeId && TERMINAL_U1_ARCHETYPE_PRESETS[archetypeId] && (
          <Typography variant="caption" sx={{ color: '#94a3b8', display: 'block', mt: 0.75 }}>
            {TERMINAL_U1_ARCHETYPE_PRESETS[archetypeId].label}
          </Typography>
        )}
      </Box>

      {warning && <Alert severity="warning" sx={{ mb: 1.5 }}>{warning}</Alert>}
      {loading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
          <CircularProgress size={32} />
        </Box>
      )}
      {error && (
        <Alert severity="error" sx={{ mb: 1.5 }}>
          Therapy Fit v4 scoring failed: {error}
        </Alert>
      )}
      {response && (
        <>
          <TierCompletenessChips tierCompleteness={response.tier_completeness} />
          <ReceiptStrip response={response} />
          <DoorStateBlacklistPanel bundle={response} />
          <TherapyFitPartitionedDrugPanels response={response} />
          {(() => {
            const p = resolveTherapyFitDrugPartition(response);
            return !p.bedside.length && !p.blacklisted.length;
          })() && (
            <Alert severity="info" sx={{ mt: 1.5 }}>
              The scorer returned no ranked drugs for this patient.
            </Alert>
          )}
        </>
      )}
    </Box>
  );
}
