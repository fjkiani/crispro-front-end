import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Divider,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import {
  fetchDosingGuidance,
  screenPatientPharmacogenes,
} from '../../lib/patientApi';
import { fieldSx, PANEL_CARD_SX, PANEL_MUTED, PANEL_SUBTEXT } from './panelTheme';

const PG_RE = /DPYD|UGT1A1|TPMT|NUDT15|CYP2C19|CYP2D6/i;

function drugLabel(row) {
  if (!row || typeof row !== 'object') return String(row ?? '—');
  return row.drug || row.name || row.drug_name || '—';
}

function normalizePgxRows(pgxBody) {
  if (Array.isArray(pgxBody?.pgx_results)) return pgxBody.pgx_results;
  if (pgxBody?.pgx_results && typeof pgxBody.pgx_results === 'object') {
    return Object.entries(pgxBody.pgx_results).map(([drugKey, val]) => ({
      drug: drugKey,
      ...(val && typeof val === 'object' ? val : { toxicity_tier: String(val) }),
    }));
  }
  if (Array.isArray(pgxBody?.results)) return pgxBody.results;
  if (Array.isArray(pgxBody?.variants)) return pgxBody.variants;
  if (Array.isArray(pgxBody?.alerts)) return pgxBody.alerts;
  return [];
}

/** Map detected pharmacogene → CPIC probe drug before falling back to v4 top drug. */
export function cpicDrugForGene(gene, fallbackDrug) {
  const g = String(gene || '').toUpperCase();
  if (g.includes('DPYD')) return '5-fluorouracil';
  if (g.includes('UGT1A1')) return 'irinotecan';
  if (g.includes('TPMT') || g.includes('NUDT15')) return 'mercaptopurine';
  if (g.includes('CYP2D6')) return 'tamoxifen';
  return fallbackDrug || 'capecitabine';
}

export default function TumorBoardPgxPanel({ patientChart, topV4DrugNames = [] }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [pgxBody, setPgxBody] = useState(null);
  const [doseGene, setDoseGene] = useState('');
  const [doseVariant, setDoseVariant] = useState('');
  const [doseDrug, setDoseDrug] = useState('');
  const [doseLoading, setDoseLoading] = useState(false);
  const [doseError, setDoseError] = useState(null);
  const [doseGuidance, setDoseGuidance] = useState(null);
  const autoDoseRan = useRef(false);
  const patientId = patientChart?.patient_id || patientChart?.patientId || patientChart?.id;

  const germline = Array.isArray(patientChart?.germline_variants) ? patientChart.germline_variants : [];

  useEffect(() => {
    autoDoseRan.current = false;
    setDoseGuidance(null);
    setDoseError(null);
  }, [patientId]);

  useEffect(() => {
    if (!patientChart) {
      setPgxBody(null);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const body = await screenPatientPharmacogenes(patientChart, topV4DrugNames);
        if (!cancelled) setPgxBody(body);
      } catch (e) {
        if (!cancelled) setError(e?.message || String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [patientChart, topV4DrugNames]);

  const actionableGermline = germline.filter((v) => {
    const gene = v.gene || v.hugo_gene_symbol || '';
    return PG_RE.test(gene);
  });

  useEffect(() => {
    if (autoDoseRan.current || actionableGermline.length === 0) return;
    const hit = actionableGermline[0];
    const gene = hit.gene || hit.hugo_gene_symbol || '';
    const variant = hit.variant || hit.hgvs_p || hit.hgvs_c || hit.protein_change || '';
    const drug = cpicDrugForGene(gene, topV4DrugNames[0] || 'capecitabine');
    setDoseGene(gene);
    setDoseVariant(variant);
    setDoseDrug(drug);
    autoDoseRan.current = true;
    (async () => {
      setDoseLoading(true);
      setDoseError(null);
      try {
        const line = Number(patientChart?.treatment_line || patientChart?.stage_info?.treatment_line || 1);
        const guidance = await fetchDosingGuidance({
          gene,
          variant,
          drug,
          treatment_line: line,
        });
        setDoseGuidance(guidance);
      } catch (e) {
        setDoseError(e?.message || String(e));
      } finally {
        setDoseLoading(false);
      }
    })();
  }, [actionableGermline, patientChart, topV4DrugNames, patientId]);

  const pgxRows = normalizePgxRows(pgxBody);

  const runDoseCalc = async () => {
    setDoseLoading(true);
    setDoseError(null);
    try {
      const line = Number(patientChart?.treatment_line || patientChart?.stage_info?.treatment_line || 1);
      const guidance = await fetchDosingGuidance({
        gene: doseGene,
        variant: doseVariant,
        drug: doseDrug,
        treatment_line: line,
      });
      setDoseGuidance(guidance);
    } catch (e) {
      setDoseError(e?.message || String(e));
    } finally {
      setDoseLoading(false);
    }
  };

  const rec = doseGuidance?.recommendations?.[0];

  return (
    <Card sx={PANEL_CARD_SX}>
      <CardContent>
        <Typography variant="overline" sx={{ color: PANEL_MUTED, letterSpacing: 1.2 }}>
          Pharmacogenomics (RUO)
        </Typography>

        {loading && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 2 }}>
            <CircularProgress size={22} sx={{ color: PANEL_SUBTEXT }} />
            <Typography variant="body2" sx={{ color: PANEL_SUBTEXT }}>
              Screening pharmacogenes…
            </Typography>
          </Box>
        )}
        {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}

        <Typography variant="subtitle2" sx={{ mt: 2, mb: 1 }}>
          Germline pharmacogenes
        </Typography>
        {germline.length === 0 ? (
          <Typography variant="body2" sx={{ color: PANEL_SUBTEXT }}>
            No actionable CPIC pharmacogene variants recorded.
          </Typography>
        ) : (
          <Stack direction="row" flexWrap="wrap" gap={1}>
            {germline.map((v, i) => {
              const gene = v.gene || v.hugo_gene_symbol || '—';
              const variant = v.variant || v.hgvs_p || v.hgvs_c || '';
              return <Chip key={i} size="small" label={`${gene}${variant ? ` ${variant}` : ''}`} />;
            })}
          </Stack>
        )}

        <Divider sx={{ borderColor: '#1e293b', my: 2 }} />

        <Typography variant="subtitle2" sx={{ mb: 1 }}>
          Per-drug PGx matrix
        </Typography>
        {pgxRows.length === 0 ? (
          <Typography variant="body2" sx={{ color: PANEL_SUBTEXT }}>
            No pgx_results returned.
          </Typography>
        ) : (
          <Table size="small" sx={{ '& td, & th': { color: '#e2e8f0', borderColor: '#1e293b' } }}>
            <TableHead>
              <TableRow>
                <TableCell>Drug</TableCell>
                <TableCell>Toxicity Tier</TableCell>
                <TableCell>Adjustment Factor</TableCell>
                <TableCell>Contraindicated</TableCell>
                <TableCell>Guidance / Alert</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {pgxRows.map((row, i) => {
                const pgx = row.pgx_screening || row;
                const alerts = pgx.alerts || row.alerts || [];
                const recs = pgx.recommendations || row.recommendations || [];
                const guidance =
                  alerts?.[0]?.message ||
                  recs?.[0]?.recommendation ||
                  row.recommendation ||
                  row.note ||
                  '—';
                return (
                  <TableRow key={drugLabel(row) !== '—' ? drugLabel(row) : i}>
                    <TableCell>{drugLabel(row)}</TableCell>
                    <TableCell>
                      {pgx.toxicity_tier || row.toxicity_tier || row.tier || row.risk_level || '—'}
                    </TableCell>
                    <TableCell>
                      {pgx.adjustment_factor != null
                        ? pgx.adjustment_factor
                        : row.adjustment_factor ?? '—'}
                    </TableCell>
                    <TableCell>
                      {pgx.contraindicated != null
                        ? String(pgx.contraindicated)
                        : row.contraindicated != null
                          ? String(row.contraindicated)
                          : '—'}
                    </TableCell>
                    <TableCell sx={{ maxWidth: 280, fontSize: '0.75rem' }}>
                      {guidance}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}

        <Divider sx={{ borderColor: '#1e293b', my: 2 }} />

        <Typography variant="subtitle2" sx={{ mb: 1 }}>
          CPIC dose calculator
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mb: 1 }}>
          <TextField size="small" label="Gene" value={doseGene} onChange={(e) => setDoseGene(e.target.value)} sx={fieldSx} />
          <TextField size="small" label="Variant" value={doseVariant} onChange={(e) => setDoseVariant(e.target.value)} sx={fieldSx} />
          <TextField size="small" label="Drug" value={doseDrug} onChange={(e) => setDoseDrug(e.target.value)} sx={fieldSx} />
          <Button variant="contained" onClick={runDoseCalc} disabled={doseLoading || !doseGene || !doseDrug}>
            Fetch guidance
          </Button>
        </Stack>
        {doseLoading && <CircularProgress size={20} sx={{ color: PANEL_SUBTEXT }} />}
        {doseError && <Alert severity="warning">{doseError}</Alert>}
        {rec && (
          <Box sx={{ mt: 1, p: 1.5, border: '1px solid #1e293b', borderRadius: 1 }}>
            {doseGuidance.contraindicated != null && (
              <Typography variant="body2">
                Contraindicated: {String(doseGuidance.contraindicated)}
              </Typography>
            )}
            {rec.contraindicated != null && (
              <Typography variant="body2">Contraindicated: {String(rec.contraindicated)}</Typography>
            )}
            {rec.adjustment_factor != null && (
              <Typography variant="body2">Adjustment factor: {rec.adjustment_factor}</Typography>
            )}
            {rec.cpic_level != null && (
              <Typography variant="body2">CPIC level: {rec.cpic_level}</Typography>
            )}
            {rec.recommended_dose && (
              <Typography variant="body2">Recommended dose: {rec.recommended_dose}</Typography>
            )}
            {rec.recommendation && <Typography variant="body2">{rec.recommendation}</Typography>}
            {Array.isArray(rec.alternatives) && rec.alternatives.length > 0 && (
              <Typography variant="caption" sx={{ color: PANEL_SUBTEXT, display: 'block', mt: 1 }}>
                Alternatives: {rec.alternatives.join('; ')}
              </Typography>
            )}
          </Box>
        )}
      </CardContent>
    </Card>
  );
}
