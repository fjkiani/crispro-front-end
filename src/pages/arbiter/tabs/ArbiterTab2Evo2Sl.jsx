import React, { useEffect, useState } from 'react';
import { Alert, Box, Chip, CircularProgress, Stack, TextField, Typography } from '@mui/material';
import { API_ROOT } from '../../../lib/apiConfig';
import { buildTherapyFitLocalRequestBody } from '../../../lib/ayeshaLocalPatientOverrides';
import { ingestTumorNgsReport } from '../../../lib/patientApi';
import { buildSlMutationsFromChart, normalizeEssentialityRow } from '../buildSlMutationsFromChart';

const DATA_UNAVAILABLE = 'DATA_UNAVAILABLE';

export default function ArbiterTab2Evo2Sl({ chart, mansCooperVariants }) {
  const [loading, setLoading] = useState(true);
  const [sl, setSl] = useState(null);
  const [bundle, setBundle] = useState(null);
  const [ngsJson, setNgsJson] = useState('');
  const [ngsResult, setNgsResult] = useState(null);
  const [showCooper, setShowCooper] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const mutations = buildSlMutationsFromChart(chart);
        const disease = chart?.disease?.type || chart?.cancer_type || 'ovarian_cancer_hgs';
        const slRes = await fetch(`${API_ROOT}/api/agents/synthetic_lethality`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            mutations,
            disease,
            options: { include_explanations: false },
          }),
        });
        const slBody = slRes.ok ? await slRes.json() : { error: `SL HTTP ${slRes.status}` };

        const { body } = buildTherapyFitLocalRequestBody();
        const bundleRes = await fetch(`${API_ROOT}/api/ayesha/therapy-fit/bundle?level=l1&efficacy_mode=fast&include_synthetic_lethality=true`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(body),
        });
        const bundleBody = bundleRes.ok ? await bundleRes.json() : null;
        if (!cancelled) {
          setSl(slBody);
          setBundle(bundleBody);
        }
      } catch (e) {
        if (!cancelled) setSl({ error: e?.message || String(e) });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [chart]);

  if (loading) {
    return <CircularProgress data-testid="arbiter-tab2-loading" />;
  }

  const prov = sl?.provenance || {};
  const depmapStatus = prov.depmap_status ?? DATA_UNAVAILABLE;
  const anchorGate = prov.anchor_gate ?? sl?.gating?.anchor_gate ?? DATA_UNAVAILABLE;
  const parpTier =
    sl?.gating?.matrix_axis_tiers?.parp_inhibitors
    ?? sl?.parp_falsification_gate?.status
    ?? DATA_UNAVAILABLE;
  const essentiality = Array.isArray(sl?.essentiality_scores) ? sl.essentiality_scores : [];
  const rows = essentiality.map(normalizeEssentialityRow).filter(Boolean);
  const cooper = mansCooperVariants ?? sl?.cooper2026_variants;

  return (
    <Stack spacing={2} data-testid="arbiter-tab2-evo2">
      <Typography variant="h6" fontWeight={800}>Evo2 &amp; Sequence Disruption</Typography>
      {sl?.error && <Alert severity="error">{sl.error}</Alert>}
      <Typography variant="body2">depmap_status: {depmapStatus}</Typography>
      <Typography variant="body2">provenance.anchor_gate: {anchorGate}</Typography>
      <Typography variant="body2">PARP axis: {String(parpTier)}</Typography>
      <Typography variant="subtitle2">3-Gate SL panel</Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
        {(sl?.recommended_drugs || []).slice(0, 6).map((d) => (
          <Chip key={d.drug_name || d.drug} label={d.drug_name || d.drug || '—'} size="small" />
        ))}
      </Box>
      <Box component="table" sx={{ width: '100%', fontSize: '0.75rem' }} data-testid="evo2-essentiality-table">
        <thead>
          <tr>
            <th>Gene</th><th>Origin</th><th>Band</th><th>Δ Nats</th><th>Signed Δ</th><th>Window</th><th>Model</th><th>Called</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.gene}-${i}`}>
              <td>{r.gene}</td>
              <td>{r.origin}</td>
              <td>{r.disruption_band}</td>
              <td>{r.total_delta_nats}</td>
              <td>{r.selected_window_signed_delta}</td>
              <td>{r.window_used}</td>
              <td>{r.evo2_model}</td>
              <td>{String(r.evo2_called)}</td>
            </tr>
          ))}
        </tbody>
      </Box>
      <TextField
        multiline
        minRows={3}
        label="Day-0 Myeloid NGS JSON"
        value={ngsJson}
        onChange={(e) => setNgsJson(e.target.value)}
        fullWidth
        data-testid="ngs-ingest-input"
      />
      <button
        type="button"
        data-testid="ngs-ingest-submit"
        onClick={async () => {
          try {
            const parsed = JSON.parse(ngsJson || '{}');
            const out = await ingestTumorNgsReport(parsed);
            setNgsResult(out);
          } catch (e) {
            setNgsResult({ error: e?.message || String(e) });
          }
        }}
      >
        POST ingest_ngs
      </button>
      {ngsResult && (
        <Typography variant="caption" component="pre">{JSON.stringify(ngsResult, null, 2)}</Typography>
      )}
      <label>
        <input type="checkbox" checked={showCooper} onChange={(e) => setShowCooper(e.target.checked)} />
        Cooper 2026 reference overlay
      </label>
      {showCooper && (
        <Typography variant="caption" data-testid="cooper2026-overlay">
          cooper2026_variants entries: {Array.isArray(cooper) ? cooper.length : DATA_UNAVAILABLE}
        </Typography>
      )}
      <Typography variant="caption">bundle SL detected: {String(bundle?.synthetic_lethality?.synthetic_lethality_detected ?? DATA_UNAVAILABLE)}</Typography>
    </Stack>
  );
}