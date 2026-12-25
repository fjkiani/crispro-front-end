import React from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Chip,
  Stack,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';

export function fmtNum(v, digits = 3) {
  if (v === null || v === undefined || v === '') return '—';
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(digits) : String(v);
}

/** Artifact lock keys ReceiptStrip must surface when present (TERMINAL U1 v2). */
export const ARTIFACT_LOCK_DISPLAY = [
  { keys: ['crispro_8d_bilinear_decoder_v2.json', 'crispro_8d_bilinear_decoder_v2'], label: '8D decoder v2' },
  { keys: ['door2_empirical_admissibility_v1.json'], label: 'Door-2 admissibility v1' },
  { keys: ['crispro_sl_ml_v2_portable.json', 'sl_ml_v2'], label: 'SL ML v2 portable' },
  { keys: ['evo2_sae_dosage_v1', 'stage1_evo2_sae_variant_dosage_v1', 'evo2_sae_variant_dosage_v1.json'], label: 'Evo2 SAE dosage v1' },
  { keys: ['multigene_kill_v2', 'stage2_multigene_kill_v2', 'crispro_multigene_kill_v2.json'], label: 'Multigene kill v2' },
  { keys: ['empirical_matrix_v2', 'stage2_empirical_gene_drug_matrix_v2', 'empirical_gene_drug_matrix_v2.json'], label: 'Empirical matrix v2' },
  { keys: ['adc_and_ras_two_door_empirical_v1', 'adc_and_ras_two_door_empirical_v1.json'], label: 'ADC+RAS two-door v1' },
];

/** Priority statistical receipt keys — never truncated away by .slice(0, 4). */
export const PRIORITY_RECEIPT_KEYS = [
  'h_plus_v2',
  'p_kill_v2',
  'contradiction_score_v2',
  'g_contra_v2',
  'sl_dosage_weights',
  'adc_3gate_operator',
];

export function pickArtifactLockEntry(locks, keys) {
  if (!locks || typeof locks !== 'object') return null;
  for (const k of keys) {
    const v = locks[k];
    if (v == null || v === '') continue;
    if (typeof v === 'string') return { key: k, sha: v };
    if (typeof v === 'object') {
      const sha = v.sha256 || v.canonical_payload_sha256 || v.raw_sha256 || v.hash || null;
      if (sha) return { key: k, sha: String(sha), extra: v };
    }
  }
  return null;
}

export function formatReceiptValue(v) {
  if (v == null) return '—';
  if (typeof v === 'number' && Number.isFinite(v)) return Number(v.toFixed(4)).toString();
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'object') {
    try {
      return JSON.stringify(v);
    } catch {
      return String(v);
    }
  }
  return String(v);
}

/**
 * Surface TERMINAL U1 v2 receipts first; never let .slice(0, 4) hide
 * h_plus_v2 / p_kill_v2 / contradiction_score_v2 / adc_3gate_operator / sl_dosage_weights.
 */
export function formatReceiptEntries(statisticalReceipts) {
  if (Array.isArray(statisticalReceipts)) {
    return statisticalReceipts.map((r, ri) => ({
      key: ri,
      text:
        typeof r === 'string'
          ? r
          : `${r.metric_name || 'metric'}: ${fmtNum(r.metric_value)}${
              r.p_value != null ? ` (p=${fmtNum(r.p_value, 4)})` : ''
            }${r.cohort ? ` · ${r.cohort}` : ''}${r.n != null ? ` n=${r.n}` : ''}`,
    }));
  }
  if (statisticalReceipts && typeof statisticalReceipts === 'object') {
    const entries = Object.entries(statisticalReceipts).filter(
      ([, v]) => v !== null && v !== undefined,
    );
    const priority = [];
    const rest = [];
    for (const [k, v] of entries) {
      const row = {
        key: k,
        text:
          typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string'
            ? `${k}: ${typeof v === 'number' ? fmtNum(v) : String(v)}`
            : v && typeof v === 'object'
              ? `${k}: ${formatReceiptValue(v)}`
              : `${k}: ${String(v)}`,
      };
      if (PRIORITY_RECEIPT_KEYS.includes(k)) priority.push(row);
      else rest.push(row);
    }
    const cappedRest = rest.slice(0, Math.max(0, 8 - priority.length));
    return [...priority, ...cappedRest];
  }
  return [];
}

export function TierCompletenessChips({ tierCompleteness }) {
  const tc = tierCompleteness || {};
  const rows = [
    {
      key: 'tier1',
      label: 'T1 Genomics',
      ok: Boolean(tc.tier1_dna_present ?? tc.tier1_dna ?? tc.tier1_genomics),
    },
    {
      key: 'tier2',
      label: 'T2 RNA',
      ok: Boolean(tc.tier2_rna_present ?? tc.tier2_rna),
    },
    {
      key: 'tier3',
      label: 'T3 Kinetics',
      ok: Boolean(tc.tier3_kinetics_present ?? tc.tier3_kinetics),
    },
  ];
  return (
    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
      {rows.map(({ key, label, ok }) => (
        <Chip
          key={key}
          size="small"
          label={`${label}: ${ok ? 'complete' : 'incomplete'}`}
          color={ok ? 'success' : 'warning'}
          variant={ok ? 'filled' : 'outlined'}
        />
      ))}
    </Stack>
  );
}

export function ReceiptStrip({ response }) {
  const twoDoor = response?.two_door_arbiter_receipt;
  const bilinear = response?.bilinear_decoder_receipt;
  const locks = response?.artifact_locks || {};
  const parpGate = response?.parp_falsification_gate;
  const lockRows = ARTIFACT_LOCK_DISPLAY.map(({ keys, label }) => {
    const hit = pickArtifactLockEntry(locks, keys);
    return hit ? { label, ...hit } : null;
  }).filter(Boolean);
  if (!lockRows.some((r) => r.label === '8D decoder v2')) {
    const legacy = locks.decoder_artifact_sha256 || locks.decoder_sha256 || null;
    if (legacy) {
      lockRows.unshift({
        label: '8D decoder v2',
        key: 'decoder_artifact_sha256',
        sha: String(legacy),
      });
    }
  }
  const hasParp = parpGate && typeof parpGate === 'object';
  if (!twoDoor && !bilinear && lockRows.length === 0 && !hasParp) return null;
  return (
    <Accordion
      disableGutters
      data-testid="therapy-fit-receipt-strip"
      sx={{
        mb: 1.5,
        bgcolor: '#0b1220',
        color: '#cbd5e1',
        border: '1px solid #1e293b',
        '&:before': { display: 'none' },
      }}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon sx={{ color: '#94a3b8' }} />}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          Clinical audit receipts (arbiter / decoder / artifact locks / PARP gate)
        </Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Stack spacing={1}>
          {twoDoor && (
            <Typography variant="caption" component="pre" sx={{ whiteSpace: 'pre-wrap', m: 0 }}>
              two_door_arbiter_receipt: {typeof twoDoor === 'string' ? twoDoor : JSON.stringify(twoDoor, null, 2)}
            </Typography>
          )}
          {bilinear && (
            <Typography variant="caption" component="pre" sx={{ whiteSpace: 'pre-wrap', m: 0 }}>
              bilinear_decoder_receipt: {typeof bilinear === 'string' ? bilinear : JSON.stringify(bilinear, null, 2)}
            </Typography>
          )}
          {lockRows.map((row) => (
            <Typography
              key={row.key}
              variant="caption"
              data-testid={`artifact-lock-${row.key}`}
              sx={{ fontFamily: 'monospace', display: 'block' }}
            >
              {row.label} ({row.key}): {String(row.sha).slice(0, 16)}…
            </Typography>
          ))}
          {hasParp && (
            <Box data-testid="parp-falsification-gate" sx={{ mt: 0.5 }}>
              <Typography variant="caption" sx={{ fontWeight: 700, display: 'block' }}>
                parp_falsification_gate
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ my: 0.5 }}>
                {parpGate.status != null && (
                  <Chip size="small" label={`status: ${parpGate.status}`} />
                )}
                {parpGate.falsified != null && (
                  <Chip
                    size="small"
                    color={parpGate.falsified ? 'error' : 'default'}
                    label={`falsified: ${String(parpGate.falsified)}`}
                  />
                )}
                {parpGate.reason != null && (
                  <Chip
                    size="small"
                    variant="outlined"
                    color={
                      String(parpGate.reason).includes('REVERSION') ||
                      String(parpGate.reason).includes('FALSIFIED')
                        ? 'warning'
                        : 'default'
                    }
                    label={`reason: ${parpGate.reason}`}
                  />
                )}
              </Stack>
              {(parpGate.reason === 'EVO2_READING_FRAME_REVERSION_DETECTED' ||
                parpGate.reason === 'GENOTYPE_FALSIFIED') && (
                <Typography variant="caption" sx={{ color: '#fbbf24', display: 'block' }}>
                  TERMINAL U1 reversion / genotype falsification active — PARP claims gated.
                </Typography>
              )}
            </Box>
          )}
        </Stack>
      </AccordionDetails>
    </Accordion>
  );
}
