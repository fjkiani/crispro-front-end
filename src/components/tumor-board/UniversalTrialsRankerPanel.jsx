import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Link,
  Stack,
  Typography,
} from '@mui/material';
import {
  buildPathABiomarkers,
  buildPathAMutationTokens,
  extractContraindicatedBlacklist,
  extractParpFalsified,
  fetchBilinearTrialsMoa,
  fetchPathATrialMatches,
  isAyeshaPatient,
  saveTrialToWorkflow,
} from '../../lib/patientApi';
import { PANEL_CARD_SX, PANEL_MUTED, PANEL_SUBTEXT } from './panelTheme';

const fmt = (v) => {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'number') return v.toFixed(3);
  return String(v);
};

/**
 * Universal 609-trial 8D bilinear + PATH-A SL-corroborated matches for ALL EMR patients.
 */
export default function UniversalTrialsRankerPanel({
  patientId,
  chart,
  v4Result,
  selectedTrialsForMtb = [],
  onQueueForMtb,
  onBilinearResult,
  onPathAResult,
}) {
  const [bilinearLoading, setBilinearLoading] = useState(false);
  const [bilinearError, setBilinearError] = useState(null);
  const [bilinear, setBilinear] = useState(null);
  const [pathALoading, setPathALoading] = useState(false);
  const [pathAError, setPathAError] = useState(null);
  const [pathA, setPathA] = useState(null);
  const [saved, setSaved] = useState({});
  const [saveError, setSaveError] = useState(null);

  const loadBilinear = useCallback(async () => {
    const patient8d = v4Result?.patient_8d_vector;
    if (!patient8d) {
      setBilinear(null);
      onBilinearResult?.(null);
      return;
    }
    setBilinearLoading(true);
    setBilinearError(null);
    try {
      const activeDoor = typeof v4Result?.active_door === 'object'
        ? (v4Result.active_door?.door || null)
        : (v4Result?.active_door || null);
      const body = await fetchBilinearTrialsMoa({
        patient8d,
        disease: v4Result?.cancer_type || chart?.cancer_type || chart?.disease || null,
        activeDoor,
        contraindicatedBlacklist: extractContraindicatedBlacklist(v4Result),
        parpFalsified: extractParpFalsified(v4Result),
        v14Subgates: v4Result?.pillar_e_v14 || v4Result?.v14_subgates || null,
        topK: 8,
      });
      setBilinear(body);
      onBilinearResult?.(body);
    } catch (e) {
      setBilinearError(e?.message || String(e));
      setBilinear(null);
      onBilinearResult?.(null);
    } finally {
      setBilinearLoading(false);
    }
  }, [v4Result, chart, onBilinearResult]);

  const loadPathA = useCallback(async () => {
    if (!chart && !patientId) return;
    setPathALoading(true);
    setPathAError(null);
    try {
      const mutations = buildPathAMutationTokens(chart || {});
      const biomarkers = buildPathABiomarkers(chart || {});
      const cancerType = chart?.cancer_type || chart?.disease || v4Result?.cancer_type || null;
      const body = await fetchPathATrialMatches({
        mutations,
        biomarkers,
        cancerType,
        topK: 6,
        enableSl: true,
      });
      setPathA(body);
      onPathAResult?.(body);
    } catch (e) {
      setPathAError(e?.message || String(e));
      setPathA(null);
      onPathAResult?.(null);
    } finally {
      setPathALoading(false);
    }
  }, [chart, patientId, v4Result, onPathAResult]);

  useEffect(() => {
    loadBilinear();
  }, [loadBilinear]);

  useEffect(() => {
    loadPathA();
  }, [loadPathA]);

  const queue = (nctId) => {
    if (!nctId || !onQueueForMtb) return;
    onQueueForMtb(nctId);
  };

  const kanban = async (trial) => {
    const id = trial?.nct_id || trial?.trial_id || trial?.nctId;
    setSaveError(null);
    try {
      await saveTrialToWorkflow(
        { ...trial, nct_id: id },
        { column: 'review_required' },
      );
      setSaved((s) => ({ ...s, [id]: true }));
    } catch (e) {
      setSaveError(e?.message || String(e));
    }
  };

  const ranked = Array.isArray(bilinear?.ranked) ? bilinear.ranked : [];
  const pathMatches = Array.isArray(pathA?.matches) ? pathA.matches : [];
  const queued = new Set(selectedTrialsForMtb || []);

  return (
    <Box data-testid="universal-trials-ranker-panel" sx={{ mb: 3 }}>
      {saveError && <Alert severity="warning" sx={{ mb: 2 }}>{saveError}</Alert>}

      <Box sx={{ ...PANEL_CARD_SX, p: 2, mb: 2 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
          <Typography variant="h6" sx={{ color: '#e2e8f0', fontWeight: 700 }}>
            609-Trial 8D Bilinear &amp; Door-Gated Matches
          </Typography>
          <Button size="small" variant="outlined" onClick={loadBilinear} disabled={bilinearLoading || !v4Result?.patient_8d_vector}>
            Refresh
          </Button>
        </Stack>
        <Typography variant="caption" sx={{ color: PANEL_MUTED, display: 'block', mb: 1 }}>
          engine: {bilinear?.engine || bilinear?.trials?.engine || 'moa_609_signed8d_v2_bilinear'} · patient: {patientId}
          {isAyeshaPatient(patientId) ? ' · AK supplemental checklist available below' : ''}
        </Typography>
        {!v4Result?.patient_8d_vector && (
          <Alert severity="info" sx={{ mb: 1 }}>Awaiting Therapy Fit v4 patient_8d_vector (Tab 1).</Alert>
        )}
        {bilinearLoading && <CircularProgress size={28} />}
        {bilinearError && <Alert severity="warning" sx={{ mb: 1 }}>Bilinear: {bilinearError}</Alert>}
        {ranked.length === 0 && !bilinearLoading && v4Result?.patient_8d_vector && (
          <Alert severity="info">No ranked bilinear trials returned.</Alert>
        )}
        <Stack spacing={1.5}>
          {ranked.map((trial, i) => {
            const nct = trial.nct_id || trial.trial_id || trial.nctId;
            return (
              <Box key={nct || i} sx={{ p: 1.5, bgcolor: '#020617', borderRadius: 1, border: '1px solid #1e293b' }}>
                <Typography variant="subtitle2" sx={{ color: '#e2e8f0', fontWeight: 700 }}>
                  {nct ? (
                    <Link href={`https://clinicaltrials.gov/study/${encodeURIComponent(nct)}`} target="_blank" rel="noopener noreferrer">
                      {nct}
                    </Link>
                  ) : '—'}
                  {' · '}
                  {trial.title || 'Untitled'}
                </Typography>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 0.75 }}>
                  <Chip size="small" label={`match_score: ${fmt(trial.match_score)}`} />
                  {trial.overall_status && <Chip size="small" variant="outlined" label={trial.overall_status} />}
                  {(trial.matched_targeted_drivers || []).slice(0, 4).map((d) => (
                    <Chip key={d} size="small" color="info" variant="outlined" label={d} />
                  ))}
                </Stack>
                <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                  <Button
                    size="small"
                    variant={queued.has(nct) ? 'contained' : 'outlined'}
                    onClick={() => queue(nct)}
                    disabled={!nct}
                  >
                    {queued.has(nct) ? 'Queued for MTB' : 'Queue for MTB Sign-Off'}
                  </Button>
                  <Button size="small" variant="outlined" onClick={() => kanban(trial)} disabled={!nct || saved[nct]}>
                    {saved[nct] ? 'Saved' : 'Save to Kanban'}
                  </Button>
                </Stack>
              </Box>
            );
          })}
        </Stack>
      </Box>

      <Box sx={{ ...PANEL_CARD_SX, p: 2 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
          <Typography variant="h6" sx={{ color: '#e2e8f0', fontWeight: 700 }}>
            PATH-A Mechanism &amp; SL-Corroborated Trials
          </Typography>
          <Button size="small" variant="outlined" onClick={loadPathA} disabled={pathALoading}>
            Refresh
          </Button>
        </Stack>
        <Typography variant="caption" sx={{ color: PANEL_SUBTEXT, display: 'block', mb: 1 }}>
          <code>/api/v1/trials/match_patient</code>
          {pathA?.synthetic_lethality?.status
            ? ` · SL status: ${pathA.synthetic_lethality.status}`
            : ''}
        </Typography>
        {pathALoading && <CircularProgress size={28} />}
        {pathAError && <Alert severity="warning" sx={{ mb: 1 }}>PATH-A: {pathAError}</Alert>}
        {pathMatches.length === 0 && !pathALoading && (
          <Alert severity="info">No PATH-A matches for current mutations/biomarkers.</Alert>
        )}
        <Stack spacing={1.5}>
          {pathMatches.map((m, i) => {
            const id = m.trial_id || m.nct_id;
            return (
              <Box key={id || i} sx={{ p: 1.5, bgcolor: '#020617', borderRadius: 1, border: '1px solid #1e293b' }}>
                <Typography variant="subtitle2" sx={{ color: '#e2e8f0', fontWeight: 700 }}>
                  {id || '—'} · {m.title || m.disease || 'Untitled'}
                </Typography>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 0.75 }}>
                  <Chip size="small" label={`fit_score: ${fmt(m.fit_score)}`} />
                  {m.primary_moa && <Chip size="small" variant="outlined" label={m.primary_moa} />}
                  {(m.overlapping_axes || []).map((ax) => (
                    <Chip key={ax} size="small" variant="outlined" label={ax} />
                  ))}
                  {m.sl_corroborated === true && (
                    <Chip
                      size="small"
                      color="success"
                      label={`SL-Corroborated${(() => {
                        const sl = m.sl_corroboration;
                        if (!sl) return '';
                        if (Array.isArray(sl)) return `: ${sl.join(', ')}`;
                        if (typeof sl === 'object') {
                          const partners = sl.partners || sl.partner_genes || sl.genes;
                          if (Array.isArray(partners) && partners.length) {
                            return `: ${partners.join(', ')}`;
                          }
                          return '';
                        }
                        return `: ${String(sl)}`;
                      })()}`}
                    />
                  )}
                </Stack>
                {m.mechanism_rationale && (
                  <Typography variant="caption" sx={{ color: PANEL_SUBTEXT, display: 'block', mt: 0.5 }}>
                    {m.mechanism_rationale}
                  </Typography>
                )}
                <Button
                  size="small"
                  sx={{ mt: 1 }}
                  variant={queued.has(id) ? 'contained' : 'outlined'}
                  onClick={() => queue(id)}
                  disabled={!id}
                >
                  {queued.has(id) ? 'Queued for MTB' : 'Queue for MTB Sign-Off'}
                </Button>
              </Box>
            );
          })}
        </Stack>
      </Box>
    </Box>
  );
}
