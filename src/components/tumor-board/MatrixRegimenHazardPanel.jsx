import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import {
  deriveDefaultRegimenDrugNames,
  evaluatePatientRegimenHazard,
  splitRegimenDrugTokens,
} from '../../lib/patientApi';
import { drugName } from './tumorBoardHelpers';
import { PANEL_CARD_SX, PANEL_MUTED, PANEL_SUBTEXT, fieldSx } from './panelTheme';

const fmt = (v, digits = 4) => {
  if (v === null || v === undefined || v === '') return '—';
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  return n.toFixed(digits);
};

/**
 * Matrix-driven S/P/E + bilateral Noisy-OR regimen kill hazard (Tab 1).
 * Auto-derives drugs from v4 ranked_drugs; lifts result via onResult for Sign-Off.
 */
export default function MatrixRegimenHazardPanel({
  patientId,
  v4Result = null,
  onResult,
}) {
  const [regimenMode, setRegimenMode] = useState('combination');
  const [drugNames, setDrugNames] = useState([]);
  const [customDrug, setCustomDrug] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const rankedOptions = useMemo(() => {
    const ranked = Array.isArray(v4Result?.ranked_drugs) ? v4Result.ranked_drugs : [];
    const blocked = Array.isArray(v4Result?.blacklisted_drugs)
      ? v4Result.blacklisted_drugs
      : (Array.isArray(v4Result?.contraindicated_blacklist) ? v4Result.contraindicated_blacklist : []);
    return { ranked, blocked };
  }, [v4Result]);

  useEffect(() => {
    const defaults = deriveDefaultRegimenDrugNames(v4Result, 2);
    if (defaults.length) setDrugNames(defaults);
  }, [v4Result]);

  const runEvaluate = useCallback(async (names = drugNames, mode = regimenMode) => {
    if (!patientId || !names.length) {
      setResult(null);
      onResult?.(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const activeMuts = Array.isArray(v4Result?._request_mutations)
        ? v4Result._request_mutations
        : null;
      const body = await evaluatePatientRegimenHazard(patientId, {
        drugNames: names,
        regimenMode: mode,
        useSequenceSignal: true,
        ...(activeMuts ? { mutations: activeMuts } : {}),
      });
      setResult(body);
      onResult?.(body);
    } catch (e) {
      setError(e?.message || String(e));
      setResult(null);
      onResult?.(null);
    } finally {
      setLoading(false);
    }
  }, [patientId, drugNames, regimenMode, onResult]);

  useEffect(() => {
    if (patientId && drugNames.length) {
      runEvaluate(drugNames, regimenMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patientId, drugNames.join('|'), regimenMode]);

  const addDrug = (raw) => {
    const tokens = splitRegimenDrugTokens(raw);
    if (!tokens.length) return;
    setDrugNames((prev) => {
      const next = [...prev];
      tokens.forEach((t) => {
        if (!next.some((n) => n.toLowerCase() === t.toLowerCase())) next.push(t);
      });
      return next;
    });
    setCustomDrug('');
  };

  const removeDrug = (name) => {
    setDrugNames((prev) => prev.filter((d) => d !== name));
  };

  const hazard = result?.regimen_hazard || {};
  const matrix = result?.per_drug_empirical_matrix || {};
  const bins = hazard?.genomic_bin_contributions || {};
  const classifiedAlterations = Array.isArray(result?.classified_alterations)
    ? result.classified_alterations
    : (Array.isArray(hazard?.classified_alterations) ? hazard.classified_alterations : []);

  return (
    <Box
      data-testid="matrix-regimen-hazard-panel"
      sx={{ ...PANEL_CARD_SX, p: 2, mt: 2 }}
    >
      <Typography variant="overline" sx={{ color: PANEL_MUTED, letterSpacing: 1.2 }}>
        Matrix S/P/E · Bilateral Noisy-OR Regimen Hazard (RUO)
      </Typography>
      <Typography variant="body2" sx={{ color: PANEL_SUBTEXT, mb: 2 }}>
        Live <code>/api/patients/:id/regimen-hazard</code> — no client-side score fabrication.
      </Typography>

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} sx={{ mb: 2 }}>
        <ToggleButtonGroup
          exclusive
          size="small"
          value={regimenMode}
          onChange={(_, v) => { if (v) setRegimenMode(v); }}
          aria-label="Regimen mode"
        >
          <ToggleButton value="combination">combination</ToggleButton>
          <ToggleButton value="monotherapy">monotherapy</ToggleButton>
        </ToggleButtonGroup>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {drugNames.map((d) => (
            <Chip
              key={d}
              label={d}
              onDelete={() => removeDrug(d)}
              color="primary"
              variant="outlined"
              size="small"
            />
          ))}
        </Stack>
      </Stack>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mb: 2 }}>
        <TextField
          size="small"
          label="Add drug"
          value={customDrug}
          onChange={(e) => setCustomDrug(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') addDrug(customDrug); }}
          sx={{ ...fieldSx, minWidth: 200 }}
        />
        <Button size="small" variant="outlined" onClick={() => addDrug(customDrug)} disabled={!customDrug.trim()}>
          Add
        </Button>
        <Button
          size="small"
          variant="contained"
          onClick={() => runEvaluate(drugNames, regimenMode)}
          disabled={loading || !drugNames.length}
        >
          Re-evaluate
        </Button>
      </Stack>

      <Typography variant="caption" sx={{ color: PANEL_MUTED, display: 'block', mb: 1 }}>
        Click ranked / blacklisted drug to add to regimen sandbox:
      </Typography>
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
        {rankedOptions.ranked.slice(0, 8).map((row, i) => {
          const name = drugName(row);
          if (!name) return null;
          return (
            <Chip
              key={`r-${name}-${i}`}
              size="small"
              label={name}
              onClick={() => addDrug(name)}
              sx={{ cursor: 'pointer' }}
            />
          );
        })}
        {rankedOptions.blocked.slice(0, 6).map((row, i) => {
          const name = typeof row === 'string' ? row : drugName(row);
          if (!name) return null;
          return (
            <Chip
              key={`b-${name}-${i}`}
              size="small"
              color="warning"
              variant="outlined"
              label={`⚠ ${name}`}
              onClick={() => addDrug(name)}
              sx={{ cursor: 'pointer' }}
            />
          );
        })}
      </Stack>

      {loading && <CircularProgress size={28} sx={{ mb: 2 }} />}
      {error && <Alert severity="warning" sx={{ mb: 2 }}>Regimen hazard: {error}</Alert>}

      {hazard?.assessed && (
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
          <Chip color="success" label={`p_kill: ${fmt(hazard.p_kill)}`} />
          <Chip label={`h+: ${fmt(hazard.h_plus)}`} />
          <Chip label={`h-: ${fmt(hazard.h_minus)}`} />
          <Chip label={`g_contra: ${fmt(hazard.g_contra)}`} />
          <Chip variant="outlined" label={`mode: ${hazard.regimen_mode || regimenMode}`} />
        </Stack>
      )}

      {Object.keys(matrix).length > 0 && (
        <Box sx={{ overflowX: 'auto', mb: 2 }}>
          <Typography variant="subtitle2" sx={{ mb: 1, color: '#cbd5e1' }}>
            Per-drug Empirical Matrix
          </Typography>
          <Table size="small" sx={{ '& td, & th': { color: '#e2e8f0', borderColor: '#1e293b' } }}>
            <TableHead>
              <TableRow>
                <TableCell>Drug</TableCell>
                <TableCell>tier_used</TableCell>
                <TableCell>support</TableCell>
                <TableCell>contradiction</TableCell>
                <TableCell>net_signal</TableCell>
                <TableCell>badges</TableCell>
                <TableCell>rationale</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {Object.entries(matrix).map(([drug, row]) => (
                <TableRow key={drug}>
                  <TableCell>{drug}</TableCell>
                  <TableCell>{row?.tier_used || '—'}</TableCell>
                  <TableCell>{fmt(row?.support_score)}</TableCell>
                  <TableCell>{fmt(row?.contradiction_score)}</TableCell>
                  <TableCell>{fmt(row?.net_signal)}</TableCell>
                  <TableCell>
                    {(row?.badges || []).map((b) => (
                      <Chip key={b} size="small" label={b} sx={{ mr: 0.5, mb: 0.5 }} />
                    ))}
                  </TableCell>
                  <TableCell>
                    <Typography variant="caption" sx={{ color: PANEL_SUBTEXT }}>
                      {(row?.rationale_notes || []).slice(0, 2).join(' · ') || '—'}
                    </Typography>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}

      {Object.keys(bins).length > 0 && (
        <Box sx={{ overflowX: 'auto', mb: 2 }}>
          <Typography variant="subtitle2" sx={{ mb: 1, color: '#cbd5e1' }}>
            2 Mb Genomic-Bin Pooling Trace
          </Typography>
          <Table size="small" sx={{ '& td, & th': { color: '#e2e8f0', borderColor: '#1e293b' } }}>
            <TableHead>
              <TableRow>
                <TableCell>Drug</TableCell>
                <TableCell>bin</TableCell>
                <TableCell>winning_alteration</TableCell>
                <TableCell>effective_delta_plus</TableCell>
                <TableCell>lfsr</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {Object.entries(bins).flatMap(([drug, drugBins]) =>
                Object.entries(drugBins || {}).map(([bin, info]) => (
                  <TableRow key={`${drug}-${bin}`}>
                    <TableCell>{drug}</TableCell>
                    <TableCell>{bin}</TableCell>
                    <TableCell>{info?.winning_alteration || '—'}</TableCell>
                    <TableCell>{fmt(info?.effective_delta_plus)}</TableCell>
                    <TableCell>{fmt(info?.lfsr, 5)}</TableCell>
                  </TableRow>
                )),
              )}
            </TableBody>
          </Table>
        </Box>
      )}

      {classifiedAlterations.length > 0 && (
        <Box data-testid="classified-alterations" sx={{ overflowX: 'auto', mb: 2 }}>
          <Typography variant="subtitle2" sx={{ mb: 1, color: '#cbd5e1' }}>
            Classified alterations (TERMINAL U1 dosage / zygosity)
          </Typography>
          <Table size="small" sx={{ '& td, & th': { color: '#e2e8f0', borderColor: '#1e293b' } }}>
            <TableHead>
              <TableRow>
                <TableCell>Gene</TableCell>
                <TableCell>HGVS</TableCell>
                <TableCell>dosage_weight</TableCell>
                <TableCell>zygosity_weight</TableCell>
                <TableCell>verdict</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {classifiedAlterations.map((alt, i) => {
                const verdict = alt?.verdict || alt?.domain_verdict;
                return (
                  <TableRow key={`${alt?.gene || 'g'}-${alt?.hgvs_p || i}`}>
                    <TableCell>{alt?.gene || '—'}</TableCell>
                    <TableCell>{alt?.hgvs_p || alt?.hgvs || alt?.primary_mode || '—'}</TableCell>
                    <TableCell>{fmt(alt?.dosage_weight)}</TableCell>
                    <TableCell>{fmt(alt?.zygosity_weight)}</TableCell>
                    <TableCell>
                      {verdict ? (
                        <Chip
                          size="small"
                          data-testid={`alteration-verdict-${verdict}`}
                          color={
                            String(verdict).includes('REVERSION') ||
                            String(verdict).includes('EXCLUDED')
                              ? 'warning'
                              : 'default'
                          }
                          label={verdict}
                          sx={{ maxWidth: 360 }}
                        />
                      ) : (
                        '—'
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Box>
      )}

      {result?.ruo && (
        <Typography variant="caption" sx={{ color: PANEL_MUTED, display: 'block', mt: 2 }}>
          Research Use Only (RUO).
        </Typography>
      )}
    </Box>
  );
}
