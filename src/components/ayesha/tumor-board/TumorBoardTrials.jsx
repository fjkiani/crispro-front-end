import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, CircularProgress, Paper, Stack, Typography } from '@mui/material';
import {
  matchTrials,
  saveTrialToWorkflow,
} from '../../../lib/patientApi';
import { extractDiagnosisLabel } from '../../tumor-board/tumorBoardHelpers';

const isMissing = (v) => v === null || v === undefined || v === '';
const fmt = (v) => (isMissing(v) ? '—' : typeof v === 'number' ? v.toFixed(3) : String(v));

/**
 * Trial matches via POST /api/v1/trials/match_patient + POST /api/rag/trials/vector-search.
 * Shows match_score, base_dot, orthogonal_subgate_dot and sl_corroborated exactly as returned.
 * Pass therapyFitResponse so vector-search can use patient_8d + candidate_drugs.
 * Pass initialResult when the parent already eagerly fetched matchTrials.
 */
export default function TumorBoardTrials({
  patientId,
  chart,
  therapyFitResponse,
  onResult,
  initialResult = null,
}) {
  const [state, setState] = useState({
    loading: false,
    error: null,
    trials: initialResult?.trials || null,
    source: initialResult?.source || null,
  });
  const [saved, setSaved] = useState({});
  const [saveError, setSaveError] = useState(null);
  const skippedInitialFetch = useRef(Boolean(initialResult?.trials));

  useEffect(() => {
    if (initialResult?.trials) {
      setState({
        loading: false,
        error: null,
        trials: initialResult.trials,
        source: initialResult.source || null,
      });
      skippedInitialFetch.current = true;
    }
  }, [initialResult]);

  const run = useCallback(async () => {
    if (!patientId) return;
    setState({ loading: true, error: null, trials: null, source: null });
    try {
      const result = await matchTrials({
        patientId,
        chart,
        therapyFitResponse,
        query: extractDiagnosisLabel(chart) || chart?.cancer_type || chart?.disease || '',
        topK: 10,
      });
      setState({ loading: false, error: null, trials: result.trials, source: result.source });
      onResult?.(result);
    } catch (e) {
      setState({ loading: false, error: e.message, trials: null, source: null });
      onResult?.(null);
    }
  }, [patientId, chart, therapyFitResponse, onResult]);

  useEffect(() => {
    if (skippedInitialFetch.current) {
      skippedInitialFetch.current = false;
      return;
    }
    run();
  }, [run]);

  const sendToKanban = async (trial) => {
    const id = trial.nct_id || trial.nctId || trial.trial_id || trial.id;
    setSaveError(null);
    try {
      await saveTrialToWorkflow(
        { ...trial, nct_id: trial.nct_id || trial.nctId || trial.trial_id || id },
        { column: 'review_required' },
      );
      setSaved((s) => ({ ...s, [id]: true }));
    } catch (e) {
      setSaveError(`Send to Kanban failed: ${e.message}`);
    }
  };

  const { loading, error, trials, source } = state;

  return (
    <Box>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.5 }}>
        <Typography variant="h6" sx={{ color: '#e2e8f0', fontWeight: 700 }}>
          Trial matches {source ? <Chip size="small" label={source} sx={{ ml: 1 }} /> : null}
        </Typography>
        <Button size="small" variant="outlined" onClick={run} disabled={loading}>Refresh</Button>
      </Stack>
      {loading && <CircularProgress size={28} />}
      {error && <Alert severity="error" sx={{ mb: 1.5 }}>Trial matching failed: {error}</Alert>}
      {saveError && <Alert severity="warning" sx={{ mb: 1.5 }}>{saveError}</Alert>}
      {trials && trials.length === 0 && <Alert severity="info">No trials returned for this patient.</Alert>}
      <Stack spacing={1.5}>
        {(trials || []).map((trial, i) => {
          const id = trial.nct_id || trial.nctId || trial.id || `trial-${i}`;
          return (
            <Paper key={id} variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{trial.title || trial.brief_title || id}</Typography>
              <Typography variant="caption" color="text.secondary">
                {trial.nct_id || trial.nctId || ''}{trial.phase ? ` · Phase ${trial.phase}` : ''}{trial.status ? ` · ${trial.status}` : ''}
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
                <Chip size="small" label={`match_score: ${fmt(trial.match_score)}`} />
                <Chip size="small" label={`base_dot: ${fmt(trial.base_dot)}`} />
                <Chip size="small" label={`orthogonal_subgate_dot: ${fmt(trial.orthogonal_subgate_dot)}`} />
                <Chip
                  size="small"
                  color={trial.sl_corroborated === true ? 'success' : 'default'}
                  variant={trial.sl_corroborated === true ? 'filled' : 'outlined'}
                  label={`sl_corroborated: ${isMissing(trial.sl_corroborated) ? '—' : String(trial.sl_corroborated)}`}
                />
              </Stack>
              <Button
                size="small"
                sx={{ mt: 1.5 }}
                variant="contained"
                disabled={Boolean(saved[id])}
                onClick={() => sendToKanban(trial)}
              >
                {saved[id] ? 'Sent to Kanban' : 'Send to Kanban'}
              </Button>
            </Paper>
          );
        })}
      </Stack>
    </Box>
  );
}
