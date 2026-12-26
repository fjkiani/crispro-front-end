import React, { useState } from 'react';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Stack, TextField, Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { recordPatientCa125Draw, ingestTumorNgsReport, screenPatientPharmacogenes } from '../../../lib/patientApi';

export default function ArbiterInputsDrawer({
  patientId,
  chart,
  manifestSha256,
  snapshotUtc,
  onLabsSubmit,
}) {
  const [ca125, setCa125] = useState('');
  const [ca125Date, setCa125Date] = useState(() => new Date().toISOString().slice(0, 10));
  const [ngs, setNgs] = useState('');
  const [blasts, setBlasts] = useState('');
  const [anc, setAnc] = useState('');
  const [platelets, setPlatelets] = useState('');
  const [hgb, setHgb] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);

  const run = async (label, fn) => {
    setBusy(label);
    setError(null);
    try {
      const out = await fn();
      setReceipt(out);
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Accordion data-testid="arbiter-inputs-drawer" sx={{ bgcolor: '#11161c', color: '#e8ecf1' }}>
      <AccordionSummary expandIcon={<ExpandMoreIcon sx={{ color: '#9aa7b5' }} />}>
        <Typography fontWeight={700}>Live Inputs &amp; Re-Score</Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Box data-testid="manifest-receipt-inspector" sx={{ mb: 2 }}>
          <Typography variant="caption" display="block">
            manifest_sha256: {manifestSha256 || 'UNSPECIFIED'}
          </Typography>
          <Typography variant="caption" display="block">
            snapshot_utc: {snapshotUtc || 'UNSPECIFIED'}
          </Typography>
        </Box>

        {error && (
          <Alert severity="error" data-testid="drawer-error" sx={{ mb: 1 }}>{error}</Alert>
        )}

        <Typography variant="subtitle2" sx={{ mt: 1 }}>Live CBC labs</Typography>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
          <TextField label="blasts_pct" size="small" value={blasts} onChange={(e) => setBlasts(e.target.value)} inputProps={{ 'data-testid': 'cbc-blasts-pct' }} />
          <TextField label="anc" size="small" value={anc} onChange={(e) => setAnc(e.target.value)} inputProps={{ 'data-testid': 'cbc-anc' }} />
          <TextField label="platelets" size="small" value={platelets} onChange={(e) => setPlatelets(e.target.value)} inputProps={{ 'data-testid': 'cbc-platelets' }} />
          <TextField label="hgb" size="small" value={hgb} onChange={(e) => setHgb(e.target.value)} inputProps={{ 'data-testid': 'cbc-hgb' }} />
        </Stack>
        <Button
          variant="contained"
          size="small"
          data-testid="cbc-submit"
          disabled={busy === 'cbc'}
          onClick={() => {
            setError(null);
            onLabsSubmit?.({
              blasts_pct: blasts,
              anc,
              platelets,
              hgb,
            });
            setReceipt({
              cbc_applied: { blasts_pct: blasts, anc, platelets, hgb },
            });
          }}
        >
          Apply CBC → recompute STATE 0
        </Button>

        <Typography variant="subtitle2" sx={{ mt: 2 }}>Quick-log CA-125</Typography>
        <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
          <TextField
            label="CA-125 value"
            value={ca125}
            onChange={(e) => setCa125(e.target.value)}
            size="small"
            inputProps={{ 'data-testid': 'ca125-value' }}
          />
          <TextField
            label="date"
            type="date"
            value={ca125Date}
            onChange={(e) => setCa125Date(e.target.value)}
            size="small"
            InputLabelProps={{ shrink: true }}
          />
        </Stack>
        <Button
          variant="outlined"
          size="small"
          data-testid="ca125-submit"
          disabled={busy === 'ca125'}
          onClick={() => run('ca125', () => recordPatientCa125Draw(patientId, { value: Number(ca125), date: ca125Date }))}
        >
          POST /api/patient/ca125/record
        </Button>

        <Typography variant="subtitle2" sx={{ mt: 2 }}>Paste / upload NGS</Typography>
        <TextField
          label="NGS ingest JSON"
          multiline
          minRows={3}
          value={ngs}
          onChange={(e) => setNgs(e.target.value)}
          fullWidth
          sx={{ my: 1 }}
          inputProps={{ 'data-testid': 'drawer-ngs-json' }}
        />
        <Button
          variant="outlined"
          size="small"
          data-testid="drawer-ngs-submit"
          disabled={busy === 'ngs'}
          onClick={() => run('ngs', () => {
            const parsed = JSON.parse(ngs || '{}');
            return ingestTumorNgsReport(parsed);
          })}
        >
          POST /api/tumor/ingest_ngs
        </Button>

        <Button
          variant="outlined"
          size="small"
          sx={{ ml: 1 }}
          data-testid="drawer-pgx-submit"
          disabled={busy === 'pgx'}
          onClick={() => run('pgx', () => screenPatientPharmacogenes(chart, []))}
        >
          POST /api/care/pharmacogene_detect
        </Button>

        {receipt && (
          <Box component="pre" data-testid="drawer-receipt" sx={{ mt: 1, fontSize: '0.7rem', overflow: 'auto' }}>
            {JSON.stringify(receipt, null, 2)}
          </Box>
        )}
      </AccordionDetails>
    </Accordion>
  );
}
