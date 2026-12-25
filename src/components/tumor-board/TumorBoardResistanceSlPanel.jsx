import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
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
  Typography,
} from '@mui/material';
import {
  fetchPatientMonitoringPlan,
  predictPatientResistance,
} from '../../lib/patientApi';
import { PANEL_CARD_SX, PANEL_MUTED, PANEL_SUBTEXT } from './panelTheme';

const URGENCY_COLOR = { CRITICAL: 'error', ELEVATED: 'warning', ROUTINE: 'default' };

function fmtNum(v) {
  if (v === null || v === undefined || v === '') return '—';
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(3) : String(v);
}

function unwrapResistance(body) {
  if (!body || typeof body !== 'object') return null;
  return body.resistance_prediction || body.prediction || body;
}

function pickV2TherapySwitchHazards(v4Result, resistanceBody) {
  const fromV4 =
    v4Result?.sae_next_hit_trajectory?.v2_therapy_switch_hazards ||
    v4Result?.therapy_fit_v4?.sae_next_hit_trajectory?.v2_therapy_switch_hazards ||
    null;
  const fromRes =
    resistanceBody?.sae_next_hit_trajectory?.v2_therapy_switch_hazards ||
    resistanceBody?.v2_therapy_switch_hazards ||
    null;
  const raw = fromV4 || fromRes;
  if (!raw || typeof raw !== 'object') return null;
  return raw;
}

export default function TumorBoardResistanceSlPanel({
  patientChart,
  trialsPayload,
  v4Result = null,
  bundle = null,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [resistance, setResistance] = useState(null);
  const [monitoringPlan, setMonitoringPlan] = useState(null);

  useEffect(() => {
    if (!patientChart) {
      setResistance(null);
      setMonitoringPlan(null);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const [resBody, monBody] = await Promise.all([
          predictPatientResistance(patientChart),
          fetchPatientMonitoringPlan(patientChart),
        ]);
        if (cancelled) return;
        setResistance(unwrapResistance(resBody));
        setMonitoringPlan(monBody);
      } catch (e) {
        if (!cancelled) setError(e?.message || String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [patientChart]);

  const slPartners =
    trialsPayload?.raw?.match_patient?.synthetic_lethality?.positive_partners ||
    trialsPayload?.raw?.synthetic_lethality?.positive_partners ||
    [];
  const partners = Array.isArray(slPartners) ? slPartners : [];

  const planRoot = monitoringPlan?.monitoring_plan || monitoringPlan;
  const ca125Mon = planRoot?.ca125_monitoring;
  const mrdCadence = planRoot?.mrd_cadence ?? monitoringPlan?.mrd_cadence;

  const signals = Array.isArray(resistance?.signals_detected) ? resistance.signals_detected : [];
  const triggers = Array.isArray(resistance?.escalation_triggers) ? resistance.escalation_triggers : [];
  const alternatives = Array.isArray(resistance?.alternatives) ? resistance.alternatives : [];
  const monitoringChanges = resistance?.monitoring_changes;
  const v2Hazards = pickV2TherapySwitchHazards(bundle || v4Result, resistance);
  const v2HazardEntries = v2Hazards
    ? Object.entries(v2Hazards).filter(([, v]) => v && typeof v === 'object')
    : [];

  return (
    <Card sx={PANEL_CARD_SX} data-testid="tumor-board-resistance-sl-panel">
      <CardContent>
        <Typography variant="overline" sx={{ color: PANEL_MUTED, letterSpacing: 1.2 }}>
          Resistance &amp; synthetic lethality (RUO)
        </Typography>

        {loading && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 2 }}>
            <CircularProgress size={22} sx={{ color: PANEL_SUBTEXT }} />
            <Typography variant="body2" sx={{ color: PANEL_SUBTEXT }}>
              Loading resistance and monitoring…
            </Typography>
          </Box>
        )}
        {error && (
          <Alert severity="error" sx={{ mt: 1 }}>
            {error}
          </Alert>
        )}

        {!loading && resistance && (
          <Box sx={{ mt: 2 }}>
            <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mb: 2 }}>
              {resistance.risk_level != null && (
                <Chip label={`Risk: ${resistance.risk_level}`} size="small" />
              )}
              <Chip label={`P: ${fmtNum(resistance.probability)}`} size="small" variant="outlined" />
              <Chip label={`Conf: ${fmtNum(resistance.confidence)}`} size="small" variant="outlined" />
              {resistance.urgency && (
                <Chip
                  label={`Urgency: ${resistance.urgency}`}
                  size="small"
                  color={URGENCY_COLOR[resistance.urgency] || 'default'}
                />
              )}
            </Stack>

            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Signals detected
            </Typography>
            {signals.length === 0 ? (
              <Typography variant="body2" sx={{ color: PANEL_SUBTEXT, mb: 2 }}>
                No signals returned.
              </Typography>
            ) : (
              <Stack spacing={1} sx={{ mb: 2 }}>
                {signals.map((s, i) => (
                  <Box key={i} sx={{ p: 1.5, border: '1px solid #1e293b', borderRadius: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {s.signal_type || 'Signal'}{' '}
                      {s.detected === true ? '(detected)' : s.detected === false ? '(not detected)' : ''}
                    </Typography>
                    {s.rationale && (
                      <Typography variant="caption" sx={{ color: PANEL_SUBTEXT }}>
                        {s.rationale}
                      </Typography>
                    )}
                  </Box>
                ))}
              </Stack>
            )}

            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Escalation triggers
            </Typography>
            {triggers.length === 0 ? (
              <Typography variant="body2" sx={{ color: PANEL_SUBTEXT, mb: 2 }}>
                None returned.
              </Typography>
            ) : (
              <Stack spacing={0.5} sx={{ mb: 2 }}>
                {triggers.map((t, i) => (
                  <Typography key={i} variant="body2">
                    {typeof t === 'string' ? t : t.trigger || t.description || JSON.stringify(t)}
                  </Typography>
                ))}
              </Stack>
            )}

            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Alternatives
            </Typography>
            {alternatives.length === 0 ? (
              <Typography variant="body2" sx={{ color: PANEL_SUBTEXT, mb: 2 }}>
                No alternatives returned.
              </Typography>
            ) : (
              <Stack spacing={1} sx={{ mb: 2 }}>
                {alternatives.map((alt, i) => (
                  <Box key={i} sx={{ p: 1.5, border: '1px solid #1e293b', borderRadius: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {alt.drug}
                      {alt.drug_class ? ` · ${alt.drug_class}` : ''}
                    </Typography>
                    {(alt.evidence_tier || alt.evidence_level) && (
                      <Chip
                        size="small"
                        label={alt.evidence_tier || alt.evidence_level}
                        sx={{ mt: 0.5 }}
                      />
                    )}
                    {alt.source_gene && (
                      <Typography variant="caption" display="block" sx={{ color: PANEL_SUBTEXT }}>
                        Source gene: {alt.source_gene}
                      </Typography>
                    )}
                    {alt.rationale && <Typography variant="body2">{alt.rationale}</Typography>}
                  </Box>
                ))}
              </Stack>
            )}

            {monitoringChanges && (
              <>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                  Monitoring changes (resistance)
                </Typography>
                <Box
                  component="pre"
                  sx={{
                    fontSize: '0.75rem',
                    color: PANEL_SUBTEXT,
                    whiteSpace: 'pre-wrap',
                    m: 0,
                    mb: 2,
                  }}
                >
                  {JSON.stringify(monitoringChanges, null, 2)}
                </Box>
              </>
            )}
          </Box>
        )}

        {v2HazardEntries.length > 0 && (
          <Box data-testid="v2-therapy-switch-hazards" sx={{ mt: 2, mb: 2 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              v2 therapy switch hazards (TERMINAL U1)
            </Typography>
            <Table size="small" sx={{ '& td, & th': { color: '#e2e8f0', borderColor: '#1e293b' } }}>
              <TableHead>
                <TableRow>
                  <TableCell>Switch</TableCell>
                  <TableCell>h+</TableCell>
                  <TableCell>p_kill</TableCell>
                  <TableCell>artifact_sha256</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {v2HazardEntries.map(([key, row]) => {
                  const rowSha = row.artifact_sha256 || v2Hazards?.artifact_sha256;
                  return (
                    <TableRow key={key} data-testid={`v2-hazard-${key}`}>
                      <TableCell>{key}</TableCell>
                      <TableCell>{fmtNum(row.h_plus ?? row.h_plus_v2)}</TableCell>
                      <TableCell>{fmtNum(row.p_kill ?? row.p_kill_v2)}</TableCell>
                      <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.7rem' }}>
                        {rowSha ? `${String(rowSha).slice(0, 16)}…` : '—'}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Box>
        )}

        <Divider sx={{ borderColor: '#1e293b', my: 2 }} />

        <Typography variant="subtitle2" sx={{ mb: 1 }}>
          CA-125 / KELIM &amp; MRD cadence
        </Typography>
        {ca125Mon ? (
          <Box
            component="pre"
            sx={{ fontSize: '0.75rem', color: PANEL_SUBTEXT, whiteSpace: 'pre-wrap', m: 0, mb: 1 }}
          >
            {JSON.stringify(ca125Mon, null, 2)}
          </Box>
        ) : (
          <Typography variant="body2" sx={{ color: PANEL_SUBTEXT, mb: 1 }}>
            No ca125_monitoring in monitoring plan response.
          </Typography>
        )}
        {mrdCadence != null && (
          <Typography variant="body2">
            MRD cadence: {typeof mrdCadence === 'object' ? JSON.stringify(mrdCadence) : String(mrdCadence)}
          </Typography>
        )}

        <Divider sx={{ borderColor: '#1e293b', my: 2 }} />

        <Typography variant="subtitle2" sx={{ mb: 1 }}>
          DepMap Chronos SL partners
        </Typography>
        {partners.length === 0 ? (
          <Alert severity="info" sx={{ bgcolor: '#1e293b', color: '#e2e8f0' }}>
            No DepMap Chronos SL partners returned.
          </Alert>
        ) : (
          <Table size="small" sx={{ '& td, & th': { color: '#e2e8f0', borderColor: '#1e293b' } }}>
            <TableHead>
              <TableRow>
                <TableCell>Partner</TableCell>
                <TableCell>Mutated</TableCell>
                <TableCell>Δ dep</TableCell>
                <TableCell>FDR</TableCell>
                <TableCell>n(mut/wt)</TableCell>
                <TableCell>Axis</TableCell>
                <TableCell>Scope</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {partners.map((p, i) => (
                <TableRow key={i}>
                  <TableCell>{p.partner_gene ?? '—'}</TableCell>
                  <TableCell>{p.mutated_gene ?? '—'}</TableCell>
                  <TableCell>{p.delta_dependency ?? '—'}</TableCell>
                  <TableCell>{p.fdr ?? '—'}</TableCell>
                  <TableCell>
                    {p.n_mut != null || p.n_wt != null ? `${p.n_mut ?? '—'}/${p.n_wt ?? '—'}` : '—'}
                  </TableCell>
                  <TableCell>{p.axis ?? '—'}</TableCell>
                  <TableCell>{p.scope ?? '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}