import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  FormControl,
  FormControlLabel,
  FormGroup,
  InputLabel,
  MenuItem,
  Select,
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
  fetchTumorBoardDecisions,
  submitTumorBoardDecision,
} from '../../lib/patientApi';
import {
  buildClinicalMtbPacketMarkdown,
  buildMtbPacket,
  defaultTherapy,
  doorStateFromV4,
  normalizeHistory,
} from './tumorBoardHelpers';
import { fieldSx, PANEL_CARD_SX, PANEL_MUTED, PANEL_SUBTEXT } from './panelTheme';

const ORDERED_TEST_OPTIONS = [
  { id: 'hrd_assay', label: 'HRD assay' },
  { id: 'cgp_tmb', label: 'CGP / TMB' },
  { id: 'rna_seq', label: 'RNA-seq' },
  { id: 'serial_ca125', label: 'Serial CA-125' },
  { id: 'ctdna_mrd', label: 'ctDNA / MRD' },
  { id: 'pharmacogenomic_retest', label: 'Pharmacogenomic retest' },
];

export { buildClinicalMtbPacketMarkdown };

export default function TumorBoardSignOffPanel({
  patientId,
  patientChart,
  v4Data,
  orderedTests = [],
  pgxClearance = '',
  defaultTrialNct = null,
  onOrderedTestsChange,
  regimenHazardResult = null,
  bilinearTrials = null,
  pathATrials = null,
  selectedTrialsForMtb = [],
}) {
  const [attending, setAttending] = useState('');
  const [therapy, setTherapy] = useState(() => defaultTherapy(v4Data));
  const [trialNct, setTrialNct] = useState(defaultTrialNct || '');
  const [door, setDoor] = useState(() => String(doorStateFromV4(v4Data) || ''));
  const [rationale, setRationale] = useState('');
  const [pgxLocal, setPgxLocal] = useState(pgxClearance);
  const [consensus, setConsensus] = useState('APPROVED_RUO');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [submitOk, setSubmitOk] = useState(null);
  const [history, setHistory] = useState([]);

  const therapyDefault = useMemo(() => defaultTherapy(v4Data), [v4Data]);
  const doorDefault = useMemo(() => String(doorStateFromV4(v4Data) || ''), [v4Data]);

  useEffect(() => {
    setTherapy(therapyDefault);
    setDoor(doorDefault);
  }, [therapyDefault, doorDefault]);

  useEffect(() => {
    setPgxLocal(pgxClearance);
  }, [pgxClearance]);

  useEffect(() => {
    if (defaultTrialNct) setTrialNct(defaultTrialNct);
  }, [defaultTrialNct]);

  const loadHistory = async () => {
    if (!patientId) return;
    try {
      const body = await fetchTumorBoardDecisions(patientId);
      setHistory(normalizeHistory(body));
    } catch {
      setHistory([]);
    }
  };

  useEffect(() => {
    loadHistory();
  }, [patientId]);

  const toggleTest = (id) => {
    const next = orderedTests.includes(id)
      ? orderedTests.filter((x) => x !== id)
      : [...orderedTests, id];
    onOrderedTestsChange?.(next);
  };

  const handleSubmit = async () => {
    if (!patientId) {
      setSubmitError('Patient ID required.');
      return;
    }
    if (!attending.trim()) {
      setSubmitError('Attending physician is required.');
      return;
    }
    if (!String(therapy || '').trim()) {
      setSubmitError('Selected therapy is required.');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    setSubmitOk(null);
    try {
      await submitTumorBoardDecision(patientId, {
        attending_physician: attending.trim(),
        selected_therapy: therapy.trim(),
        selected_trial_nct: trialNct || null,
        door_state: door || null,
        active_door_snapshot: door || null,
        rationale,
        clinical_rationale: rationale,
        ordered_tests: orderedTests,
        ordered_assays: orderedTests,
        pgx_clearance: pgxLocal,
        consensus_status: consensus,
      });
      setSubmitOk('Decision submitted.');
      await loadHistory();
    } catch (e) {
      setSubmitError(e?.message || String(e));
    } finally {
      setSubmitting(false);
    }
  };

  const packetFields = () => ({
    patientId,
    attending,
    therapy,
    trialNct,
    door,
    rationale,
    orderedTests,
    pgxClearance: pgxLocal,
    status: consensus,
    patientChart,
    v4Data,
    regimenHazardResult,
    bilinearTrials,
    pathATrials,
    selectedTrialsForMtb,
    decisions: history,
  });

  const copyPacket = async () => {
    const md = buildMtbPacket(packetFields());
    try {
      await navigator.clipboard.writeText(md);
      setSubmitOk('MTB packet copied to clipboard.');
    } catch (e) {
      setSubmitError(e?.message || 'Clipboard unavailable.');
    }
  };

  const copyClinicalPacket = async () => {
    const md = buildClinicalMtbPacketMarkdown(packetFields());
    try {
      await navigator.clipboard.writeText(md);
      setSubmitOk('Copied!');
    } catch (e) {
      setSubmitError(e?.message || 'Clipboard unavailable.');
    }
  };

  const downloadClinicalPacket = () => {
    const md = buildClinicalMtbPacketMarkdown(packetFields());
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MTB_Packet_${patientId || 'patient'}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setSubmitOk('MTB packet downloaded.');
  };

  return (
    <Card sx={PANEL_CARD_SX}>
      <CardContent>
        <Typography variant="overline" sx={{ color: PANEL_MUTED, letterSpacing: 1.2 }}>
          MTB sign-off (RUO)
        </Typography>

        <Stack spacing={2} sx={{ mt: 2 }}>
          <TextField
            required
            size="small"
            label="Attending physician"
            value={attending}
            onChange={(e) => setAttending(e.target.value)}
            sx={fieldSx}
          />
          <TextField
            size="small"
            label="Selected therapy"
            value={therapy}
            onChange={(e) => setTherapy(e.target.value)}
            sx={fieldSx}
          />
          <TextField
            size="small"
            label="Selected trial NCT"
            value={trialNct}
            onChange={(e) => setTrialNct(e.target.value)}
            sx={fieldSx}
          />
          <TextField
            size="small"
            label="Door state"
            value={door}
            onChange={(e) => setDoor(e.target.value)}
            sx={fieldSx}
          />
          <TextField
            multiline
            minRows={3}
            size="small"
            label="Rationale"
            value={rationale}
            onChange={(e) => setRationale(e.target.value)}
            sx={fieldSx}
          />
          <TextField
            size="small"
            label="PGx clearance"
            value={pgxLocal}
            onChange={(e) => setPgxLocal(e.target.value)}
            sx={fieldSx}
          />
          <FormControl size="small" sx={fieldSx}>
            <InputLabel id="tb-consensus">Consensus status</InputLabel>
            <Select
              labelId="tb-consensus"
              label="Consensus status"
              value={consensus}
              onChange={(e) => setConsensus(e.target.value)}
            >
              <MenuItem value="APPROVED_RUO">APPROVED_RUO</MenuItem>
              <MenuItem value="DEFERRED">DEFERRED</MenuItem>
              <MenuItem value="REJECTED">REJECTED</MenuItem>
            </Select>
          </FormControl>

          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              Ordered tests
            </Typography>
            <FormGroup>
              {ORDERED_TEST_OPTIONS.map((opt) => (
                <FormControlLabel
                  key={opt.id}
                  control={
                    <Checkbox
                      checked={orderedTests.includes(opt.id)}
                      onChange={() => toggleTest(opt.id)}
                      sx={{ color: PANEL_SUBTEXT }}
                    />
                  }
                  label={<Typography variant="body2">{opt.label}</Typography>}
                />
              ))}
            </FormGroup>
          </Box>

          <Stack direction="row" flexWrap="wrap" gap={1}>
            <Button variant="contained" onClick={handleSubmit} disabled={submitting}>
              Submit decision
            </Button>
            <Button variant="outlined" onClick={copyPacket}>
              Copy MTB packet
            </Button>
            <Button
              variant="outlined"
              color="secondary"
              onClick={copyClinicalPacket}
              data-testid="copy-clinical-mtb-packet"
            >
              Copy Clinical MTB Packet (Markdown)
            </Button>
            <Button
              variant="outlined"
              color="secondary"
              onClick={downloadClinicalPacket}
              data-testid="download-clinical-mtb-packet"
            >
              Download MTB Packet (.md)
            </Button>
            <Button variant="outlined" onClick={() => window.print()}>
              Print / export
            </Button>
          </Stack>
        </Stack>

        {submitError && <Alert severity="error" sx={{ mt: 2 }}>{submitError}</Alert>}
        {submitOk && <Alert severity="success" sx={{ mt: 2 }}>{submitOk}</Alert>}

        <Typography variant="subtitle2" sx={{ mt: 3, mb: 1 }}>
          Decision history
        </Typography>
        {history.length === 0 ? (
          <Typography variant="body2" sx={{ color: PANEL_SUBTEXT }}>
            No prior decisions returned.
          </Typography>
        ) : (
          <Table size="small" sx={{ '& td, & th': { color: '#e2e8f0', borderColor: '#1e293b' } }}>
            <TableHead>
              <TableRow>
                <TableCell>ID</TableCell>
                <TableCell>Time</TableCell>
                <TableCell>Attending</TableCell>
                <TableCell>Therapy</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {history.map((row, i) => (
                <TableRow key={row.decision_id || i}>
                  <TableCell>{row.decision_id ?? '—'}</TableCell>
                  <TableCell>{row.timestamp || row.created_at || '—'}</TableCell>
                  <TableCell>{row.attending_physician || row.attending || '—'}</TableCell>
                  <TableCell>{row.selected_therapy || row.therapy || '—'}</TableCell>
                  <TableCell>{row.consensus_status || row.status || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}