import React from 'react';
import {
  Alert,
  Box,
  Chip,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { fmtNum, formatReceiptEntries } from './TherapyFitV4ReceiptStrip';
import { resolveTherapyFitDrugPartition } from '../../lib/therapyFitDrugPartition';

export function RankedDrugTable({ drugs, title = 'Ranked drugs (live Therapy Fit v4)', badge = null }) {
  if (!Array.isArray(drugs) || drugs.length === 0) return null;
  return (
    <Box sx={{ mt: 2, overflowX: 'auto' }}>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }} flexWrap="wrap" useFlexGap>
        <Typography variant="subtitle2" sx={{ color: '#e2e8f0', fontWeight: 700 }}>
          {title}
        </Typography>
        {badge && <Chip size="small" label={badge} color="default" />}
      </Stack>
      <Table size="small" sx={{ minWidth: 720, '& td, & th': { color: '#cbd5e1', borderColor: '#1e293b' } }}>
        <TableHead>
          <TableRow>
            <TableCell>#</TableCell>
            <TableCell>Drug</TableCell>
            <TableCell>Calibrated Prob</TableCell>
            <TableCell>OOF AUROC</TableCell>
            <TableCell>MoA</TableCell>
            <TableCell>Evidence</TableCell>
            <TableCell>Receipts</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {drugs.map((d, i) => {
            const drugLabel = d.drug_name || d.drug || d.name || '—';
            const mergedReceipts = {
              ...(d.statistical_receipts || {}),
              ...(d.p_kill_v2 != null ? { p_kill_v2: d.p_kill_v2 } : {}),
              ...(d.h_plus_v2 != null ? { h_plus_v2: d.h_plus_v2 } : {}),
              ...(d.contradiction_score_v2 != null
                ? { contradiction_score_v2: d.contradiction_score_v2 }
                : {}),
              ...(d.g_contra_v2 != null ? { g_contra_v2: d.g_contra_v2 } : {}),
            };
            const receiptEntries = formatReceiptEntries(mergedReceipts);
            const badgeChips = [];
            if (d.door) badgeChips.push(String(d.door));
            if (d.fda_approved) badgeChips.push('FDA Approved');
            if (Array.isArray(d.evidence_badges)) {
              d.evidence_badges.filter(Boolean).forEach((b) => badgeChips.push(String(b)));
            }
            const evidenceSummary =
              typeof d.evidence_summary === 'string' ? d.evidence_summary : null;
            return (
              <TableRow key={drugLabel !== '—' ? drugLabel : i}>
                <TableCell>{d.rank ?? i + 1}</TableCell>
                <TableCell>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{drugLabel}</Typography>
                  {d.drug_class && (
                    <Typography variant="caption" color="text.secondary">{d.drug_class}</Typography>
                  )}
                </TableCell>
                <TableCell>{fmtNum(d.calibrated_response_prob)}</TableCell>
                <TableCell>{fmtNum(d.oof_head_auroc)}</TableCell>
                <TableCell sx={{ maxWidth: 220 }}>
                  <Typography variant="caption">
                    {d.moa_description || d.moa || d.drug_class || '—'}
                  </Typography>
                </TableCell>
                <TableCell sx={{ maxWidth: 280 }}>
                  {evidenceSummary && (
                    <Typography variant="caption" display="block" sx={{ mb: 0.5, whiteSpace: 'normal' }}>
                      {evidenceSummary}
                    </Typography>
                  )}
                  <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                    {!evidenceSummary && badgeChips.length === 0 && (
                      <Typography variant="caption">—</Typography>
                    )}
                    {badgeChips.slice(0, 4).map((b) => (
                      <Chip key={b} size="small" label={b} />
                    ))}
                  </Stack>
                </TableCell>
                <TableCell sx={{ maxWidth: 320 }} data-testid="drug-statistical-receipts">
                  {receiptEntries.length === 0 ? (
                    <Typography variant="caption">—</Typography>
                  ) : (
                    receiptEntries.map((r) => (
                      <Typography
                        key={r.key}
                        variant="caption"
                        display="block"
                        data-testid={`receipt-${r.key}`}
                        sx={{ wordBreak: 'break-word' }}
                      >
                        {r.text}
                      </Typography>
                    ))
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Box>
  );
}

export default function TherapyFitPartitionedDrugPanels({ response }) {
  const partition = resolveTherapyFitDrugPartition(response);
  const hasAny =
    partition.bedside.length
    || partition.exploratory.length
    || partition.preclinical.length
    || partition.blacklisted.length;

  if (!hasAny) return null;

  return (
    <Box data-testid="therapy-fit-drug-partition">
      {partition.mode === 'UNPARTITIONED_FALLBACK' && (
        <Alert severity="warning" sx={{ mt: 1.5 }}>
          UNPARTITIONED_FALLBACK — legacy ranked_drugs only (no bedside / exploratory partition in payload).
        </Alert>
      )}
      <RankedDrugTable
        drugs={partition.bedside}
        title="Bedside clinical drugs (primary)"
        badge={partition.mode === 'partitioned' ? 'FDR partition' : 'UNPARTITIONED_FALLBACK'}
      />
      <RankedDrugTable
        drugs={partition.exploratory}
        title="Exploratory / FDR-failed (research)"
        badge="exploratory"
      />
      <RankedDrugTable
        drugs={partition.preclinical}
        title="Preclinical mechanistic probes"
        badge="preclinical"
      />
      {partition.blacklisted.length > 0 && (
        <Box sx={{ mt: 2 }}>
          <Typography variant="subtitle2" sx={{ color: '#f87171', fontWeight: 700, mb: 1 }}>
            Contraindications / blacklisted drugs
          </Typography>
          <RankedDrugTable drugs={partition.blacklisted} title="Blacklisted" badge="contraindicated" />
        </Box>
      )}
    </Box>
  );
}