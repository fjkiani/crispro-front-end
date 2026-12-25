import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  LinearProgress,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  fetchPatientCa125History,
  recordPatientCa125Draw,
} from '../../lib/patientApi';
import { PANEL_CARD_SX, PANEL_MUTED, PANEL_SUBTEXT, fieldSx } from './panelTheme';

function isOvarianDisease(chart) {
  const s = String(
    chart?.cancer_type || chart?.disease || chart?.diagnosis?.primary || '',
  ).toLowerCase();
  return /ovar|hgsoc|hgs/.test(s);
}

/**
 * Longitudinal CA-125 / KELIM trajectory (Tab 3 Resistance & Monitoring).
 */
export default function Ca125KineticsTrajectoryCard({ patientId, patientChart = null }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [payload, setPayload] = useState(null);
  const [value, setValue] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [recording, setRecording] = useState(false);

  const load = useCallback(async () => {
    if (!patientId) return;
    setLoading(true);
    setError(null);
    try {
      const body = await fetchPatientCa125History(patientId);
      setPayload(body);
    } catch (e) {
      setError(e?.message || String(e));
      setPayload(null);
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    load();
  }, [load]);

  const history = useMemo(() => {
    const h = Array.isArray(payload?.history) ? payload.history : [];
    return h
      .map((row) => ({
        date: row?.date || row?.timestamp || '',
        value: Number(row?.value),
        cycle: row?.cycle,
      }))
      .filter((r) => Number.isFinite(r.value));
  }, [payload]);

  const show = history.length > 0 || isOvarianDisease(patientChart);
  if (!show && !loading && !error) return null;

  const baseline = payload?.ca125_baseline ?? history[0]?.value ?? null;
  const current = payload?.ca125_current ?? history[history.length - 1]?.value ?? null;
  const pctChange = (baseline != null && current != null && baseline !== 0)
    ? ((current - baseline) / baseline) * 100
    : null;
  const kelimK = payload?.kelim_k;
  const kelimCat = payload?.kelim_category
    || (kelimK == null ? null : (Number(kelimK) >= 1.0 ? 'favorable' : 'unfavorable'));
  const maxVal = Math.max(...history.map((h) => h.value), current || 0, 1);

  const handleRecord = async () => {
    if (!value) return;
    setRecording(true);
    setError(null);
    try {
      await recordPatientCa125Draw(patientId, { value, date });
      setValue('');
      await load();
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setRecording(false);
    }
  };

  return (
    <Box data-testid="ca125-kinetics-card" sx={{ ...PANEL_CARD_SX, p: 2, mb: 2 }}>
      <Typography variant="overline" sx={{ color: PANEL_MUTED, letterSpacing: 1.2 }}>
        CA-125 / KELIM Trajectory (RUO)
      </Typography>

      {loading && <CircularProgress size={28} sx={{ my: 2 }} />}
      {error && <Alert severity="warning" sx={{ my: 1 }}>{error}</Alert>}

      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ my: 1.5 }}>
        <Chip size="small" label={`Baseline: ${baseline ?? '—'}`} />
        <Chip size="small" color="primary" label={`Latest: ${current ?? '—'}`} />
        {pctChange != null && (
          <Chip
            size="small"
            color={pctChange > 0 ? 'warning' : 'success'}
            label={`${pctChange >= 0 ? '+' : ''}${pctChange.toFixed(1)}%`}
          />
        )}
        {kelimK != null && (
          <Chip
            size="small"
            color={String(kelimCat).toLowerCase().includes('unfav') ? 'error' : 'success'}
            label={`KELIM K=${Number(kelimK).toFixed(2)} (${kelimCat || '—'})`}
          />
        )}
        <Chip size="small" variant="outlined" label={`n=${payload?.count ?? history.length}`} />
      </Stack>

      {history.length > 0 && (
        <Box sx={{ mb: 2 }}>
          <Typography variant="caption" sx={{ color: PANEL_SUBTEXT, display: 'block', mb: 1 }}>
            Trajectory
          </Typography>
          <Stack spacing={0.75}>
            {history.map((row, i) => (
              <Box key={`${row.date}-${i}`}>
                <Stack direction="row" justifyContent="space-between">
                  <Typography variant="caption" sx={{ color: PANEL_SUBTEXT }}>
                    {row.date || `draw ${i + 1}`}
                    {row.cycle != null ? ` · c${row.cycle}` : ''}
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#e2e8f0' }}>{row.value}</Typography>
                </Stack>
                <LinearProgress
                  variant="determinate"
                  value={Math.min(100, (row.value / maxVal) * 100)}
                  sx={{ height: 6, borderRadius: 1, bgcolor: '#1e293b', '& .MuiLinearProgress-bar': { bgcolor: '#38bdf8' } }}
                />
              </Box>
            ))}
          </Stack>
        </Box>
      )}

      {history.length === 0 && !loading && (
        <Alert severity="info" sx={{ mb: 2 }}>
          No CA-125 draws on file. Log a measurement to unlock KELIM / GCIG early-warning.
        </Alert>
      )}

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
        <TextField
          size="small"
          type="number"
          label="CA-125 value"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          sx={{ ...fieldSx, width: 140 }}
        />
        <TextField
          size="small"
          type="date"
          label="Date"
          InputLabelProps={{ shrink: true }}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          sx={{ ...fieldSx, width: 160 }}
        />
        <Button
          size="small"
          variant="contained"
          onClick={handleRecord}
          disabled={recording || !value}
        >
          Log draw
        </Button>
        <Button size="small" variant="outlined" onClick={load} disabled={loading}>
          Refresh
        </Button>
      </Stack>
    </Box>
  );
}
