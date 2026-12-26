import React, { useEffect, useState } from 'react';
import {
  Alert, Box, Chip, CircularProgress, Collapse, IconButton, Stack, Table, TableBody,
  TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { API_ROOT } from '../../../lib/apiConfig';
import { fetchMansPreparedness } from '../../../lib/arbiterApi';
import { ingestTumorNgsReport } from '../../../lib/patientApi';
import { buildSlMutationsFromChart, evo2MathInvariant, normalizeEssentialityRow } from '../buildSlMutationsFromChart';

const DATA_UNAVAILABLE = 'DATA_UNAVAILABLE';

export default function ArbiterTab2Evo2Sl({ chart, mansCooperVariants }) {
  const [loading, setLoading] = useState(true);
  const [sl, setSl] = useState(null);
  const [ngsJson, setNgsJson] = useState('');
  const [ngsResult, setNgsResult] = useState(null);
  const [ngsError, setNgsError] = useState(null);
  const [showCooper, setShowCooper] = useState(false);
  const [openMath, setOpenMath] = useState({});
  const [sentMutations, setSentMutations] = useState([]);
  const [cooperLocal, setCooperLocal] = useState(Array.isArray(mansCooperVariants) ? mansCooperVariants : []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const mutations = buildSlMutationsFromChart(chart);
        setSentMutations(mutations);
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
        if (!cancelled) setSl(slBody);
      } catch (e) {
        if (!cancelled) setSl({ error: e?.message || String(e) });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [chart]);

  useEffect(() => {
    if (Array.isArray(mansCooperVariants) && mansCooperVariants.length > 0) {
      setCooperLocal(mansCooperVariants);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      try {
        const body = await fetchMansPreparedness(chart?.patient_id || chart?.patientId || 'AK');
        if (!cancelled) setCooperLocal(Array.isArray(body?.cooper2026_variants) ? body.cooper2026_variants : []);
      } catch {
        if (!cancelled) setCooperLocal([]);
      }
    })();
    return () => { cancelled = true; };
  }, [mansCooperVariants, chart?.patient_id, chart?.patientId]);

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
  const cooper = Array.isArray(cooperLocal) ? cooperLocal : [];
  const calibrationStatus = prov.calibration_status ?? DATA_UNAVAILABLE;
  const provisionalBandGenes = Array.isArray(prov.provisional_band_genes) ? prov.provisional_band_genes : [];
  const provisionalSet = new Set(provisionalBandGenes.map((g) => String(g).toUpperCase()));

  return (
    <Stack spacing={2} data-testid="arbiter-tab2-evo2">
      <Typography variant="h6" fontWeight={800}>Evo2 &amp; Sequence Disruption</Typography>
      {sl?.error && <Alert severity="error">{sl.error}</Alert>}

      <Box data-testid="sl-request-alleles">
        <Typography variant="subtitle2">SL request alleles ({sentMutations.length})</Typography>
        {sentMutations.map((m) => (
          <Typography key={m.gene} variant="caption" display="block">
            {m.gene} {m.chrom}:{m.pos} {m.ref}&gt;{m.alt} {m.build}
          </Typography>
        ))}
      </Box>

      <Box data-testid="sl-calibration-provenance" sx={{ border: '1px solid #334', p: 1.5, borderRadius: 1 }}>
        <Typography variant="subtitle1" fontWeight={700}>Evo2 calibration provenance</Typography>
        <Typography variant="body2" data-testid="provenance-calibration-status">
          provenance.calibration_status: {String(calibrationStatus)}
        </Typography>
        <Typography variant="body2" data-testid="provenance-provisional-band-genes">
          provenance.provisional_band_genes: {provisionalBandGenes.length ? provisionalBandGenes.join(', ') : DATA_UNAVAILABLE}
        </Typography>
      </Box>

      <Box data-testid="sl-3gate-panel" sx={{ border: '1px solid #334', p: 1.5, borderRadius: 1 }}>
        <Typography variant="subtitle1" fontWeight={700}>3-Gate SL panel</Typography>
        <Typography variant="body2">Gate 1 provenance.anchor_gate: {String(anchorGate)}</Typography>
        <Typography variant="body2">Gate 2 provenance.depmap_status: {String(depmapStatus)}</Typography>
        <Typography variant="body2" data-testid="parp-axis-tier">
          Gate 3 gating.matrix_axis_tiers.parp_inhibitors: {String(parpTier)}
        </Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 1 }}>
          {(sl?.recommended_drugs || []).map((d) => (
            <Chip key={d.drug_name || d.drug} label={d.drug_name || d.drug || '—'} size="small" data-testid="recommended-drug-chip" />
          ))}
        </Box>
      </Box>

      <Table size="small" data-testid="evo2-essentiality-table">
        <TableHead>
          <TableRow>
            <TableCell />
            <TableCell>Gene</TableCell>
            <TableCell>total_delta_nats</TableCell>
            <TableCell>selected_window_signed_delta</TableCell>
            <TableCell>window_used</TableCell>
            <TableCell>disruption_band</TableCell>
            <TableCell>evo2_model</TableCell>
            <TableCell>calibration_status</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r, i) => {
            const math = evo2MathInvariant(r);
            return (
              <React.Fragment key={`${r.gene}-${i}`}>
                <TableRow>
                  <TableCell>
                    <IconButton
                      size="small"
                      data-testid={`math-toggle-${r.gene}`}
                      onClick={() => setOpenMath((prev) => ({ ...prev, [r.gene]: !prev[r.gene] }))}
                    >
                      {openMath[r.gene] ? '−' : '+'}
                    </IconButton>
                  </TableCell>
                  <TableCell>{r.gene}</TableCell>
                  <TableCell>{r.total_delta_nats}</TableCell>
                  <TableCell>{r.selected_window_signed_delta}</TableCell>
                  <TableCell>{r.window_used}</TableCell>
                  <TableCell>{r.disruption_band}</TableCell>
                  <TableCell>{r.evo2_model}</TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      color={provisionalSet.has(String(r.gene).toUpperCase()) ? 'warning' : 'default'}
                      label={
                        provisionalSet.has(String(r.gene).toUpperCase())
                          ? `${calibrationStatus} · PROVISIONAL_BAND`
                          : String(calibrationStatus)
                      }
                      data-testid={`calibration-pill-${r.gene}`}
                    />
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell colSpan={8} sx={{ py: 0 }}>
                    <Collapse in={Boolean(openMath[r.gene])}>
                      <Typography variant="caption" data-testid={`math-invariant-${r.gene}`}>
                        window * max(0, -selected_window_signed_delta) == total_delta_nats
                        {' → '}
                        {r.window_used} * max(0, -({r.selected_window_signed_delta})) = {math.expected ?? DATA_UNAVAILABLE}
                        {' vs '}
                        {math.actual ?? DATA_UNAVAILABLE}
                        {' · '}
                        {math.ok ? 'INVARIANT_PASS' : `INVARIANT_${math.reason}`}
                      </Typography>
                    </Collapse>
                  </TableCell>
                </TableRow>
              </React.Fragment>
            );
          })}
        </TableBody>
      </Table>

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
          setNgsError(null);
          try {
            const parsed = JSON.parse(ngsJson || '{}');
            const out = await ingestTumorNgsReport(parsed);
            setNgsResult(out);
          } catch (e) {
            setNgsError(e?.message || String(e));
          }
        }}
      >
        POST /api/tumor/ingest_ngs
      </button>
      {ngsError && <Alert severity="error">{ngsError}</Alert>}
      {ngsResult && (
        <Typography variant="caption" component="pre">{JSON.stringify(ngsResult, null, 2)}</Typography>
      )}

      <label>
        <input
          type="checkbox"
          checked={showCooper}
          onChange={(e) => setShowCooper(e.target.checked)}
          data-testid="cooper-overlay-toggle"
        />
        Cooper 2026 reference overlay (25-row)
      </label>
      {showCooper && (
        <Table size="small" data-testid="cooper2026-overlay">
          <TableHead>
            <TableRow>
              <TableCell>case_label</TableCell>
              <TableCell>origin</TableCell>
              <TableCell>gene</TableCell>
              <TableCell>hgvs_c</TableCell>
              <TableCell>hgvs_p</TableCell>
              <TableCell>vaf_pct</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {cooper.map((row, i) => (
              <TableRow key={`${row.case_label}-${row.hgvs_c}-${i}`}>
                <TableCell>{row.case_label || '—'}</TableCell>
                <TableCell>{row.origin || '—'}</TableCell>
                <TableCell>{row.gene || '—'}</TableCell>
                <TableCell>{row.hgvs_c || '—'}</TableCell>
                <TableCell>{row.hgvs_p || '—'}</TableCell>
                <TableCell>{row.vaf_pct || '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {showCooper && cooper.length === 0 && (
        <Typography variant="caption">{DATA_UNAVAILABLE}</Typography>
      )}
    </Stack>
  );
}
