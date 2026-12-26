import React, { useEffect, useState } from 'react';
import {
  Alert, Box, Chip, CircularProgress, FormControl, InputLabel, MenuItem, Select,
  Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography,
} from '@mui/material';
import { fetchMansPreparedness } from '../../../lib/arbiterApi';

const DATA_UNAVAILABLE = 'DATA_UNAVAILABLE';

export default function ArbiterTab3Mans({ patientId, cachedMans }) {
  const [mans, setMans] = useState(cachedMans);
  const [loading, setLoading] = useState(!cachedMans);
  const [forkFilter, setForkFilter] = useState('');
  const [lineFilter, setLineFilter] = useState('');
  const [priorFilter, setPriorFilter] = useState('');
  const [tmnFilter, setTmnFilter] = useState('');

  useEffect(() => {
    if (cachedMans) {
      setMans(cachedMans);
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const body = await fetchMansPreparedness(patientId);
        if (!cancelled) setMans(body);
      } catch (e) {
        if (!cancelled) setMans({ error: e?.message || String(e) });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [patientId, cachedMans]);

  if (loading) return <CircularProgress data-testid="arbiter-tab3-loading" />;
  if (mans?.error) return <Alert severity="error">{mans.error}</Alert>;
  if (!mans) return <Alert severity="warning">{DATA_UNAVAILABLE}</Alert>;

  const guard = mans.beataml_priming?.scope_guardrails;
  const trials = mans.nyc_adult_trials?.trials || [];
  const counts = mans.nyc_adult_trials?.counts || {};
  const worldRows = mans.world_mbd4_aml_dossier?.cases || mans.world_mbd4_aml_dossier?.rows || [];

  const filteredTrials = trials.filter((t) => {
    if (forkFilter && t.fork_bucket !== forkFilter) return false;
    if (lineFilter && t.disease_line !== lineFilter) return false;
    if (priorFilter && t.prior_malignancy_tier !== priorFilter) return false;
    if (tmnFilter && t.t_mn_status !== tmnFilter) return false;
    return true;
  });

  return (
    <Stack spacing={2} data-testid="arbiter-tab3-mans">
      <Typography variant="h6" fontWeight={800}>BeatAML 2.0 &amp; MANS Matrix</Typography>
      <Typography variant="caption">manifest_sha256: {mans.manifest_sha256 || DATA_UNAVAILABLE}</Typography>
      <Typography variant="caption">snapshot_utc: {mans.snapshot_utc || DATA_UNAVAILABLE}</Typography>

      {guard && (
        <Alert severity="warning" data-testid="scope-guardrails-box">
          clinical_hma_ven_os_validated: {String(guard.clinical_hma_ven_os_validated)}
          {guard.hsct_bias_warning ? ` · ${guard.hsct_bias_warning}` : ''}
          {Array.isArray(guard.absent_drugs) && guard.absent_drugs.length > 0
            ? ` · absent_drugs: ${guard.absent_drugs.join(', ')}`
            : ''}
        </Alert>
      )}

      <Typography variant="subtitle2">Priming gauge (BCL2 − BCL2A1 − MCL1)</Typography>
      <Typography variant="body2">
        {mans.beataml_priming?.composite_label || DATA_UNAVAILABLE}
      </Typography>
      {Array.isArray(mans.cooper2026_variants) && (
        <Typography variant="caption" data-testid="mans-cooper2026-count">
          cooper2026_variants: {mans.cooper2026_variants.length}
        </Typography>
      )}

      <Typography variant="subtitle2">World MBD4-AML cases</Typography>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Case</TableCell>
            <TableCell>data_completeness</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {(Array.isArray(worldRows) ? worldRows : []).slice(0, 9).map((row, i) => (
            <TableRow key={row.case_label || row.case_id || i}>
              <TableCell>{row.case_label || row.case_id || row.label || '—'}</TableCell>
              <TableCell>{row.data_completeness ?? DATA_UNAVAILABLE}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Typography variant="subtitle2">
        NYC Adult Recruiting Trials ({mans.nyc_adult_trials?.adult_trial_count ?? DATA_UNAVAILABLE})
      </Typography>
      <Stack direction="row" spacing={1} flexWrap="wrap">
        {Object.entries(counts.fork_bucket || {}).map(([k, v]) => (
          <Chip key={`fork-${k}`} label={`fork_bucket ${k}: ${v}`} size="small" onClick={() => setForkFilter(k)} />
        ))}
        {Object.entries(counts.prior_malignancy_tier || {}).map(([k, v]) => (
          <Chip key={`prior-${k}`} label={`prior_malignancy_tier ${k}: ${v}`} size="small" onClick={() => setPriorFilter(k)} />
        ))}
        {Object.entries(counts.t_mn_status || {}).map(([k, v]) => (
          <Chip key={`tmn-${k}`} label={`t_mn_status ${k}: ${v}`} size="small" onClick={() => setTmnFilter(k)} />
        ))}
      </Stack>
      <FormControl size="small" sx={{ minWidth: 160 }}>
        <InputLabel>disease_line</InputLabel>
        <Select value={lineFilter} label="disease_line" onChange={(e) => setLineFilter(e.target.value)}>
          <MenuItem value="">ALL</MenuItem>
          {Object.keys(counts.disease_line || {}).map((k) => (
            <MenuItem key={k} value={k}>{k}</MenuItem>
          ))}
        </Select>
      </FormControl>

      {filteredTrials.map((t) => (
        <Box key={t.nct_id} sx={{ border: '1px solid #334', borderRadius: 1, p: 1, mb: 1 }}>
          <Typography fontWeight={700}>{t.nct_id}</Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
            {(t.clean_drugs || []).map((d) => (
              <Chip key={d} label={d} size="small" data-testid="clean-drug-chip" />
            ))}
          </Box>
          <Typography variant="caption" display="block">
            targets: {(t.molecular_targets || []).join(', ') || DATA_UNAVAILABLE}
          </Typography>
          <Typography variant="caption" display="block">
            institution_tags: {(t.institution_tags || []).join(', ') || DATA_UNAVAILABLE} · snapshot_utc: {t.snapshot_utc || DATA_UNAVAILABLE} · source: {t.source || DATA_UNAVAILABLE}
          </Typography>
        </Box>
      ))}
    </Stack>
  );
}