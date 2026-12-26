import React, { useState } from 'react';
import {
  Accordion, AccordionDetails, AccordionSummary, Box, Button, TextField, Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { recordPatientCa125Draw, ingestTumorNgsReport, screenPatientPharmacogenes } from '../../../lib/patientApi';

export default function ArbiterInputsDrawer({ patientId, chart, manifestSha256 }) {
  const [ca125, setCa125] = useState('');
  const [ngs, setNgs] = useState('');
  const [receipt, setReceipt] = useState(null);

  return (
    <Accordion data-testid="arbiter-inputs-drawer" sx={{ bgcolor: '#11161c', color: '#e8ecf1' }}>
      <AccordionSummary expandIcon={<ExpandMoreIcon sx={{ color: '#9aa7b5' }} />}>
        <Typography fontWeight={700}>Live Inputs &amp; Re-Score</Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Typography variant="caption" display="block" sx={{ mb: 1 }}>
          manifest_sha256: {manifestSha256 || 'UNSPECIFIED'}
        </Typography>
        <TextField
          label="CA-125 value"
          value={ca125}
          onChange={(e) => setCa125(e.target.value)}
          size="small"
          fullWidth
          sx={{ mb: 1 }}
        />
        <Button
          variant="outlined"
          size="small"
          onClick={async () => {
            const out = await recordPatientCa125Draw(patientId, { value: Number(ca125), units: 'U/mL' });
            setReceipt(out);
          }}
        >
          POST ca125/record
        </Button>
        <TextField
          label="NGS ingest JSON"
          multiline
          minRows={3}
          value={ngs}
          onChange={(e) => setNgs(e.target.value)}
          fullWidth
          sx={{ my: 1 }}
        />
        <Button
          variant="outlined"
          size="small"
          onClick={async () => {
            const out = await ingestTumorNgsReport(JSON.parse(ngs || '{}'));
            setReceipt(out);
          }}
        >
          POST ingest_ngs
        </Button>
        <Button
          variant="outlined"
          size="small"
          sx={{ ml: 1 }}
          onClick={async () => {
            const out = await screenPatientPharmacogenes(chart, []);
            setReceipt(out);
          }}
        >
          POST pharmacogene_detect
        </Button>
        {receipt && (
          <Box component="pre" sx={{ mt: 1, fontSize: '0.7rem', overflow: 'auto' }}>
            {JSON.stringify(receipt, null, 2)}
          </Box>
        )}
      </AccordionDetails>
    </Accordion>
  );
}