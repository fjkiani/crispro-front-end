import React, { useEffect, useState } from 'react';
import { Alert, Box, CircularProgress, Stack, TextField, Typography } from '@mui/material';
import { API_ROOT } from '../../../lib/apiConfig';
import { buildTherapyFitLocalRequestBody } from '../../../lib/ayeshaLocalPatientOverrides';
import { ingestTumorNgsReport } from '../../../lib/patientApi';

export default function ArbiterTab2Evo2Sl({ chart }) {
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
        const slRes = await fetch(`${API_ROOT}/api/agents/synthetic_lethality`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            mutations: chart?.tumor_context?.somatic_mutations || [],
            disease: chart?.disease?.type || 'ovarian_cancer_hgs',
            options: { include_explanations: false },
          }),
        });
        const slBody = slRes.ok ? await slRes.json() : null;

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

  const rows = sl?.evo2_sequence_disruption?.variants
    || sl?.provenance?.evo2?.variants
    || sl?.disrupted_genes
    || [];
  const depmapStatus = sl?.provenance?.depmap_status ?? 'UNSPECIFIED';

  return (
    <Stack spacing={2} data-testid="arbiter-tab2-evo2">
      <Typography variant="h6" fontWeight={800}>Evo2 &amp; Sequence Disruption</Typography>
      {sl?.error && <Alert severity="error">{sl.error}</Alert>}
      <Typography variant="body2">depmap_status: {depmapStatus}</Typography>
      <Typography variant="subtitle2">3-Gate SL panel</Typography>
      <Typography variant="caption">Gate 1 Sequence Anchor · Gate 2 DepMap/Isogenic · Gate 3 Drug Axes</Typography>
      <Box component="table" sx={{ width: '100%', fontSize: '0.75rem' }}>
        <thead>
          <tr>
            <th>Gene</th><th>Origin</th><th>Disruption</th><th>Δ Nats</th>
          </tr>
        </thead>
        <tbody>
          {(Array.isArray(rows) ? rows : []).slice(0, 12).map((r, i) => (
            <tr key={i}>
              <td>{r.gene ?? r.symbol ?? '—'}</td>
              <td>{r.origin ?? '—'}</td>
              <td>{r.disruption_band ?? r.band ?? '—'}</td>
              <td>{r.total_delta_nats ?? r.delta_nats ?? '—'}</td>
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
        <Typography variant="caption">cooper2026_variants overlay — UNSPECIFIED until backend receipt</Typography>
      )}
      <Typography variant="caption">bundle SL detected: {String(bundle?.synthetic_lethality?.synthetic_lethality_detected ?? 'UNSPECIFIED')}</Typography>
    </Stack>
  );
}