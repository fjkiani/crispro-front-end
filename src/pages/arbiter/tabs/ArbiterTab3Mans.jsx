import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Chip, CircularProgress, Collapse, Stack, Table, TableBody, TableCell,
  TableHead, TableRow, Typography,
} from '@mui/material';
import { fetchMansPreparedness } from '../../../lib/arbiterApi';

const DATA_UNAVAILABLE = 'DATA_UNAVAILABLE';

function FacetPills({ name, counts, value, onChange, testidPrefix }) {
  const entries = Object.entries(counts || {});
  return (
    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap data-testid={`${testidPrefix}-facets`}>
      <Chip
        label={`${name}: ALL`}
        size="small"
        color={!value ? 'primary' : 'default'}
        onClick={() => onChange('')}
        data-testid={`${testidPrefix}-all`}
      />
      {entries.map(([k, v]) => (
        <Chip
          key={`${name}-${k}`}
          label={`${name} ${k}: ${v}`}
          size="small"
          color={value === k ? 'primary' : 'default'}
          onClick={() => onChange(k)}
          data-testid={`${testidPrefix}-${k}`}
        />
      ))}
    </Stack>
  );
}

export default function ArbiterTab3Mans({ patientId, cachedMans }) {
  const [mans, setMans] = useState(cachedMans);
  const [loading, setLoading] = useState(!cachedMans);
  const [forkFilter, setForkFilter] = useState('');
  const [lineFilter, setLineFilter] = useState('');
  const [priorFilter, setPriorFilter] = useState('');
  const [tmnFilter, setTmnFilter] = useState('');
  const [instFilter, setInstFilter] = useState('');
  const [caseFilter, setCaseFilter] = useState('');
  const [openElig, setOpenElig] = useState({});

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

  const trials = mans?.nyc_adult_trials?.trials || [];
  const counts = mans?.nyc_adult_trials?.counts || {};
  const worldRows = mans?.world_mbd4_aml_dossier?.cases || [];

  const filteredTrials = useMemo(() => trials.filter((t) => {
    if (forkFilter && t.fork_bucket !== forkFilter) return false;
    if (lineFilter && t.disease_line !== lineFilter) return false;
    if (priorFilter && t.prior_malignancy_tier !== priorFilter) return false;
    if (tmnFilter && t.t_mn_status !== tmnFilter) return false;
    if (instFilter && !(t.institution_tags || []).includes(instFilter)) return false;
    return true;
  }), [trials, forkFilter, lineFilter, priorFilter, tmnFilter, instFilter]);

  const filteredCases = useMemo(() => {
    const rows = Array.isArray(worldRows) ? worldRows : [];
    if (!caseFilter) return rows;
    return rows.filter((r) => r.data_completeness === caseFilter);
  }, [worldRows, caseFilter]);

  if (loading) return <CircularProgress data-testid="arbiter-tab3-loading" />;
  if (mans?.error) return <Alert severity="error">{mans.error}</Alert>;
  if (!mans) return <Alert severity="warning">{DATA_UNAVAILABLE}</Alert>;

  const guard = mans.beataml_priming?.scope_guardrails;
  const forkOs = Array.isArray(mans.beataml_priming?.clean_fork_os) ? mans.beataml_priming.clean_fork_os : [];
  const forkA = forkOs.find((r) => r.group === 'ForkA');
  const forkB = forkOs.find((r) => r.group === 'PureForkB');
  const cox = Array.isArray(mans.beataml_priming?.hma_ven_os_cox_n27) ? mans.beataml_priming.hma_ven_os_cox_n27 : [];
  const veneto = mans.beataml_priming?.deooverlap_wave_split?.venetoclax || [];
  const completenessValues = [...new Set((worldRows || []).map((r) => r.data_completeness).filter(Boolean))];

  return (
    <Stack spacing={2} data-testid="arbiter-tab3-mans">
      <Typography variant="h6" fontWeight={800}>BeatAML 2.0 &amp; MANS Matrix</Typography>
      <Typography variant="caption">manifest_sha256: {mans.manifest_sha256 || DATA_UNAVAILABLE}</Typography>
      <Typography variant="caption">snapshot_utc: {mans.snapshot_utc || DATA_UNAVAILABLE}</Typography>

      <Box data-testid="fork-comparator">
        <Typography variant="subtitle1" fontWeight={700}>Fork A vs Fork B (beataml_priming.clean_fork_os)</Typography>
        {forkA && forkB ? (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>group</TableCell>
                <TableCell>n_patients</TableCell>
                <TableCell>median_os_months</TableCell>
                <TableCell>cr_rate</TableCell>
                <TableCell>hsct_rate</TableCell>
                <TableCell>logrank_p_vs_DeNovoTP53WT</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {[forkA, forkB].map((r) => (
                <TableRow key={r.group} data-testid={`fork-row-${r.group}`}>
                  <TableCell>{r.group}</TableCell>
                  <TableCell>{r.n_patients}</TableCell>
                  <TableCell>{r.median_os_months}</TableCell>
                  <TableCell>{r.cr_rate}</TableCell>
                  <TableCell>{r.hsct_rate}</TableCell>
                  <TableCell>{r.logrank_p_vs_DeNovoTP53WT}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Typography variant="body2">{DATA_UNAVAILABLE}</Typography>
        )}
      </Box>

      <Box data-testid="priming-gauge">
        <Typography variant="subtitle1" fontWeight={700}>BCL2 − BCL2A1 − MCL1 priming gauge</Typography>
        {cox.length > 0 ? (
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>predictor</TableCell>
                <TableCell>HR</TableCell>
                <TableCell>p</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {cox.map((r) => (
                <TableRow key={r.predictor}>
                  <TableCell>{r.predictor}</TableCell>
                  <TableCell>{r.HR}</TableCell>
                  <TableCell>{r.p}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Typography variant="body2">{DATA_UNAVAILABLE}</Typography>
        )}
        {Array.isArray(veneto) && veneto.length > 0 && (
          <Typography variant="caption" display="block">
            ex vivo venetoclax rho_test:{' '}
            {veneto.map((v) => `${v.predictor}=${v.rho_test}`).join(' · ')}
          </Typography>
        )}
      </Box>

      {guard && (
        <Alert severity="warning" data-testid="scope-guardrails-box">
          NON-DISMISSIBLE scope_guardrails · clinical_hma_ven_os_validated: {String(guard.clinical_hma_ven_os_validated)}
          {guard.hsct_bias_warning ? ` · ${guard.hsct_bias_warning}` : ''}
          {Array.isArray(guard.absent_drugs) && guard.absent_drugs.length > 0
            ? ` · absent_drugs: ${guard.absent_drugs.join(', ')}`
            : ''}
          {Array.isArray(guard.items) && guard.items.length > 0
            ? ` · items: ${guard.items.length}`
            : ''}
        </Alert>
      )}

      {Array.isArray(mans.cooper2026_variants) && (
        <Typography variant="caption" data-testid="mans-cooper2026-count">
          cooper2026_variants: {mans.cooper2026_variants.length}
        </Typography>
      )}

      <Typography variant="subtitle2">World MBD4-AML cases ({filteredCases.length})</Typography>
      <FacetPills
        name="data_completeness"
        counts={Object.fromEntries(completenessValues.map((k) => [k, worldRows.filter((r) => r.data_completeness === k).length]))}
        value={caseFilter}
        onChange={setCaseFilter}
        testidPrefix="case-completeness"
      />
      <Table size="small" data-testid="world-cases-table">
        <TableHead>
          <TableRow>
            <TableCell>case_label</TableCell>
            <TableCell>pmid</TableCell>
            <TableCell>data_completeness</TableCell>
            <TableCell>frontline_regimen</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {filteredCases.map((row, i) => (
            <TableRow key={row.case_label || i} data-testid={`world-case-${row.case_label || i}`}>
              <TableCell>{row.case_label || row.case_id || '—'}</TableCell>
              <TableCell>{row.pmid || '—'}</TableCell>
              <TableCell>
                <Chip size="small" label={row.data_completeness ?? DATA_UNAVAILABLE} data-testid="case-completeness-badge" />
              </TableCell>
              <TableCell>{row.frontline_regimen || '—'}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Typography variant="subtitle2">
        NYC Adult Recruiting Trials ({mans.nyc_adult_trials?.adult_trial_count ?? DATA_UNAVAILABLE}
        {' · showing '}
        {filteredTrials.length})
      </Typography>
      <FacetPills name="fork_bucket" counts={counts.fork_bucket} value={forkFilter} onChange={setForkFilter} testidPrefix="fork" />
      <FacetPills name="disease_line" counts={counts.disease_line} value={lineFilter} onChange={setLineFilter} testidPrefix="line" />
      <FacetPills name="prior_malignancy_tier" counts={counts.prior_malignancy_tier} value={priorFilter} onChange={setPriorFilter} testidPrefix="prior" />
      <FacetPills name="t_mn_status" counts={counts.t_mn_status} value={tmnFilter} onChange={setTmnFilter} testidPrefix="tmn" />
      <FacetPills name="institution_tags" counts={counts.institution_tags} value={instFilter} onChange={setInstFilter} testidPrefix="inst" />

      <Box data-testid="nyc-trials-table">
        {filteredTrials.map((t) => {
          const src = t.source && typeof t.source === 'object' ? t.source : {};
          return (
            <Box key={t.nct_id} sx={{ border: '1px solid #334', borderRadius: 1, p: 1, mb: 1 }} data-testid={`trial-row-${t.nct_id}`}>
              <Typography fontWeight={700}>{t.nct_id} · {src.brief_title || ''}</Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                {(t.clean_drugs || []).map((d) => (
                  <Chip key={d} label={d} size="small" data-testid="clean-drug-chip" />
                ))}
                {(t.molecular_targets || []).map((m) => (
                  <Chip key={m} label={m} size="small" variant="outlined" data-testid="molecular-target-badge" />
                ))}
                {(t.institution_tags || []).map((tag) => (
                  <Chip key={tag} label={tag} size="small" color="info" />
                ))}
              </Box>
              <Typography variant="caption" display="block">
                fork_bucket: {t.fork_bucket} · disease_line: {t.disease_line} · prior_malignancy_tier: {t.prior_malignancy_tier}
                {' · '}t_mn_status: {t.t_mn_status} · snapshot_utc: {t.snapshot_utc || DATA_UNAVAILABLE}
              </Typography>
              <Chip
                size="small"
                label={openElig[t.nct_id] ? 'Hide eligibility clauses' : 'Expand eligibility clauses'}
                onClick={() => setOpenElig((prev) => ({ ...prev, [t.nct_id]: !prev[t.nct_id] }))}
                data-testid={`elig-toggle-${t.nct_id}`}
              />
              <Collapse in={Boolean(openElig[t.nct_id])}>
                <Box data-testid={`elig-clause-${t.nct_id}`} sx={{ mt: 1 }}>
                  <Typography variant="caption" display="block">
                    verbatim_prior_malignancy_clause: {src.verbatim_prior_malignancy_clause || DATA_UNAVAILABLE}
                  </Typography>
                  <Typography variant="caption" display="block">
                    prior_washout_clause: {src.prior_washout_clause || DATA_UNAVAILABLE}
                  </Typography>
                  <Typography variant="caption" display="block">
                    t_mn_evidence: {src.t_mn_evidence || DATA_UNAVAILABLE}
                  </Typography>
                  <Typography variant="caption" display="block">
                    nyc_recruiting_sites: {src.nyc_recruiting_sites || DATA_UNAVAILABLE}
                  </Typography>
                </Box>
              </Collapse>
            </Box>
          );
        })}
      </Box>
    </Stack>
  );
}
