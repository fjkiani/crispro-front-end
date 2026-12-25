/**
 * DoorStateBlacklistPanel — surfaces Therapy Fit v4 payload keys.
 *
 * Legacy bundle keys (still supported):
 *   door_state, ranked_drugs, contraindicated_blacklist, sae_next_hit_trajectory
 *
 * V4 score response keys:
 *   active_door (+ door_rationale, two_door_arbiter_receipt), blacklisted_drugs,
 *   ranked_drugs[{bilinear_8d_score, composite_score, gate_status, pgx_status,
 *   scoring_engine_source, door}], parp_falsification_gate, pillar_e_v14, pillar_e_v12,
 *   patient_8d_vector, artifact_locks, bilinear_decoder_receipt
 *
 * Null-safety: unmeasured values are never coerced to 0. A missing/disabled RNA-dependent
 * pillar renders "UNMEASURED (RNA Required)" plus its skip_reason.
 */
import React from 'react';
import {
  Alert,
  Box,
  Chip,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { ARTIFACT_LOCK_DISPLAY, pickArtifactLockEntry } from './TherapyFitV4ReceiptStrip';

export const UNMEASURED_RNA = 'UNMEASURED (RNA Required)';
const UNMEASURED = 'UNMEASURED';

/** Canonical TherapyFitV4Response.patient_8d_vector keys (SIGNED_AXIS_ORDER). */
export const SIGNED_AXIS_8D = [
  ['d1_ddr_rs', 'D1 · DDR / Replication Stress'],
  ['d2_hibernation_sen', 'D2 · Hibernation / Senescence (Door-2)'],
  ['d3_rtk_egfr_addiction', 'D3 · RTK / EGFR / HER2 Addiction'],
  ['d4_ras_raf_oncogenic', 'D4 · RAS / RAF / MAPK Oncogenic'],
  ['d5_io_effector', 'D5 · IO Effector / Antigen Presentation'],
  ['d6_stroma_myeloid_barrier', 'D6 · Stroma / Myeloid / TGF-beta Barrier'],
  ['d7_surface_adc_payload', 'D7 · Surface ADC Target & Payload'],
  ['d8_angio_metabolic_safety', 'D8 · Angiogenesis / Metabolic / Safety'],
];
export const LEGACY_AXIS_8D = ['ddr', 'mapk', 'pi3k', 'vegf', 'her2', 'io', 'efflux', 'rss'];
const SIGNED_KEYS = SIGNED_AXIS_8D.map(([k]) => k);

const isMissing = (v) => v === null || v === undefined || v === '';

function drugName(entry) {
  if (!entry) return '';
  if (typeof entry === 'string') return entry;
  return entry.drug || entry.name || entry.drug_name || entry.id || String(entry);
}

function blacklistReason(entry) {
  if (!entry || typeof entry === 'string') return '';
  return (
    entry.reason ||
    entry.rationale ||
    entry.blacklist_reason ||
    entry.note ||
    entry.door ||
    ''
  );
}

function normalizeList(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object') return Object.values(raw);
  return [];
}

function fmtScore(v) {
  if (isMissing(v)) return '—';
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(3) : String(v);
}

/** Short display label for Door-2 universal admissibility verdicts. */
export function summarizeAdmissibilityVerdict(rawVerdict) {
  if (rawVerdict == null || rawVerdict === '') return null;
  const v = String(rawVerdict);
  if (v === 'AUTHORIZED_DOOR2') {
    return { label: 'AUTHORIZED_DOOR2', color: 'success' };
  }
  if (v === 'QUARANTINE_ASSAY_DISCORDANT') {
    return { label: 'QUARANTINED', color: 'warning' };
  }
  if (v === 'REJECTED_INADMISSIBLE') {
    return { label: 'REJECTED', color: 'error' };
  }
  return { label: v, color: 'default' };
}

export function pickAdmissibilityVerdict(drugRow) {
  if (!drugRow || typeof drugRow !== 'object') return null;
  if (!isMissing(drugRow.verdict)) {
    return summarizeAdmissibilityVerdict(drugRow.verdict);
  }
  const ua = drugRow.statistical_receipts?.ml_fusion?.universal_admissibility;
  if (ua && typeof ua === 'object') {
    const hit = Object.values(ua).find((entry) => entry && !isMissing(entry.verdict));
    if (hit) return summarizeAdmissibilityVerdict(hit.verdict);
  }
  return null;
}

function fmtValue(v, missingLabel = UNMEASURED) {
  if (isMissing(v)) return missingLabel;
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(3);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

function pickKey(bundle, key) {
  const sources = [bundle, bundle.therapy_fit_v4, bundle.levels?.L1];
  for (const src of sources) {
    if (src && Object.prototype.hasOwnProperty.call(src, key)) return src[key];
  }
  return undefined;
}

function pickFirstDefined(bundle, keys) {
  for (const k of keys) {
    const v = pickKey(bundle, k);
    if (!isMissing(v)) return v;
  }
  return undefined;
}

function hasKey(bundle, key) {
  return [bundle, bundle.therapy_fit_v4, bundle.levels?.L1].some(
    (src) => src && Object.prototype.hasOwnProperty.call(src, key),
  );
}

function mergeBlacklists(...lists) {
  const seen = new Set();
  const out = [];
  lists.flatMap(normalizeList).forEach((entry) => {
    const name = drugName(entry).toLowerCase();
    const key = name || JSON.stringify(entry);
    if (seen.has(key)) return;
    seen.add(key);
    out.push(entry);
  });
  return out;
}

function JsonDetails({ title, value }) {
  if (isMissing(value)) return null;
  return (
    <Box component="details" sx={{ '& summary': { cursor: 'pointer', fontWeight: 700, fontSize: 14 } }}>
      <summary>{title}</summary>
      <Typography variant="body2" component="pre" sx={{ m: 0, mt: 1, whiteSpace: 'pre-wrap', fontSize: 12 }}>
        {typeof value === 'string' ? value : JSON.stringify(value, null, 2)}
      </Typography>
    </Box>
  );
}

function PillarCard({ name, pillar }) {
  const disabled = isMissing(pillar) || (typeof pillar === 'object' && pillar.enabled === false);
  const skipReason =
    pillar && typeof pillar === 'object'
      ? pillar.skip_reason || pillar.reason || pillar.skipped_reason
      : null;

  if (disabled) {
    return (
      <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, borderStyle: 'dashed', flex: 1, minWidth: 220 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{name}</Typography>
        <Chip size="small" label={UNMEASURED_RNA} sx={{ mt: 0.5 }} />
        {skipReason && (
          <Typography variant="caption" display="block" color="text.secondary" sx={{ mt: 0.75 }}>
            skip_reason: {String(skipReason)}
          </Typography>
        )}
      </Paper>
    );
  }

  if (typeof pillar !== 'object') {
    return (
      <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, flex: 1, minWidth: 220 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{name}</Typography>
        <Typography variant="body2">{fmtValue(pillar)}</Typography>
      </Paper>
    );
  }

  const entries = Object.entries(pillar).filter(([k]) => k !== 'enabled');
  return (
    <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, flex: 1, minWidth: 220 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{name}</Typography>
      <Stack spacing={0.25} sx={{ mt: 0.5 }}>
        {entries.map(([k, v]) => (
          <Typography key={k} variant="caption" color="text.secondary">
            {k}: {fmtValue(v, UNMEASURED_RNA)}
          </Typography>
        ))}
      </Stack>
    </Paper>
  );
}

function Patient8dVector({ vector }) {
  if (isMissing(vector)) return null;

  let entries;
  if (Array.isArray(vector)) {
    // Prefer signed-axis labels when length matches 8; otherwise index labels.
    entries = vector.map((v, i) => {
      const signed = SIGNED_AXIS_8D[i];
      const label = signed ? signed[1] : `dim_${i}`;
      return [signed ? signed[0] : `dim_${i}`, label, v];
    });
  } else if (typeof vector === 'object') {
    const hasSigned = SIGNED_KEYS.some((k) => Object.prototype.hasOwnProperty.call(vector, k));
    if (hasSigned) {
      // ONLY the 8 signed axes — never fabricate legacy ddr..rss phantoms alongside.
      entries = SIGNED_AXIS_8D.map(([k, label]) => [k, label, vector[k]]);
    } else {
      entries = LEGACY_AXIS_8D.map((k) => [k, k, vector[k]]);
    }
  } else {
    return null;
  }

  return (
    <Box>
      <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 700 }}>patient_8d_vector</Typography>
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
        {entries.map(([k, label, v]) => (
          <Chip
            key={k}
            size="small"
            variant={isMissing(v) ? 'outlined' : 'filled'}
            label={`${label}: ${isMissing(v) ? UNMEASURED : fmtScore(v)}`}
          />
        ))}
      </Stack>
    </Box>
  );
}

function gateTokens(gate) {
  if (isMissing(gate)) return [];
  const text = typeof gate === 'string' ? gate : JSON.stringify(gate);
  const tokens = [];
  if (/GENOTYPE_FALSIFIED/i.test(text)) tokens.push('GENOTYPE_FALSIFIED');
  if (/EVO2_READING_FRAME_REVERSION_DETECTED/i.test(text)) tokens.push('EVO2_READING_FRAME_REVERSION_DETECTED');
  return tokens;
}

export default function DoorStateBlacklistPanel({ bundle }) {
  if (!bundle) return null;

  const activeDoor = pickFirstDefined(bundle, ['active_door']);
  const doorRationale = pickFirstDefined(bundle, ['door_rationale']);
  const arbiterReceipt = pickFirstDefined(bundle, ['two_door_arbiter_receipt']);
  const legacyDoorState =
    bundle.door_state ||
    bundle.therapy_fit_v4?.door_state ||
    bundle.levels?.L1?.door_state ||
    null;
  const doorState = !isMissing(activeDoor) ? activeDoor : legacyDoorState;

  const ranked = normalizeList(
    bundle.ranked_drugs ||
      bundle.therapy_fit_v4?.ranked_drugs ||
      bundle.levels?.L1?.ranked_drugs ||
      bundle.levels?.L1?.efficacy?.drugs,
  );

  const blacklist = mergeBlacklists(
    pickKey(bundle, 'contraindicated_blacklist'),
    pickKey(bundle, 'blacklisted_drugs'),
  );

  const trajectory =
    bundle.sae_next_hit_trajectory ||
    bundle.therapy_fit_v4?.sae_next_hit_trajectory ||
    bundle.levels?.L1?.sae_next_hit_trajectory ||
    null;

  const parpGate = pickKey(bundle, 'parp_falsification_gate');
  const patient8d = pickKey(bundle, 'patient_8d_vector');
  const artifactLocks = pickKey(bundle, 'artifact_locks');
  const decoderReceipt = pickKey(bundle, 'bilinear_decoder_receipt');
  const pillarV14 = pickKey(bundle, 'pillar_e_v14');
  const pillarV12 = pickKey(bundle, 'pillar_e_v12');

  const hasV4Signal =
    !isMissing(doorState) ||
    ranked.length > 0 ||
    blacklist.length > 0 ||
    !isMissing(trajectory) ||
    !isMissing(parpGate) ||
    !isMissing(patient8d) ||
    !isMissing(artifactLocks) ||
    !isMissing(decoderReceipt) ||
    hasKey(bundle, 'pillar_e_v14') ||
    hasKey(bundle, 'pillar_e_v12') ||
    !isMissing(pillarV14) ||
    !isMissing(pillarV12);

  if (!hasV4Signal) return null;

  const showPillars =
    hasKey(bundle, 'pillar_e_v14') ||
    hasKey(bundle, 'pillar_e_v12') ||
    ranked.length > 0 ||
    !isMissing(doorState);

  const blacklistNames = blacklist.map(drugName);
  const hasOlaparib = blacklistNames.some((n) => /olaparib/i.test(n));
  const hasVismodegib = blacklistNames.some((n) => /vismodegib/i.test(n));
  const falsifiedTokens = gateTokens(parpGate);

  const doorLabel = isMissing(doorState)
    ? null
    : typeof doorState === 'string' || typeof doorState === 'number'
      ? String(doorState)
      : doorState?.state || doorState?.door || doorState?.label || JSON.stringify(doorState);
  const doorFieldName = !isMissing(activeDoor) ? 'active_door' : 'door_state';

  const showV4Columns = ranked.some(
    (d) =>
      d &&
      typeof d === 'object' &&
      ['bilinear_8d_score', 'composite_score', 'gate_status', 'pgx_status', 'scoring_engine_source'].some(
        (k) => !isMissing(d[k]),
      ),
  );
  const showAdmissibilityCol = ranked.some((d) => pickAdmissibilityVerdict(d));

  const artifactLockChips = ARTIFACT_LOCK_DISPLAY.map(({ keys, label }) => {
    const entry = pickArtifactLockEntry(artifactLocks, keys);
    if (!entry) return null;
    const shortSha = entry.sha.length > 16 ? `${entry.sha.slice(0, 12)}…` : entry.sha;
    return { label, shortSha, key: label };
  }).filter(Boolean);

  return (
    <Paper elevation={0} sx={{ p: 2.5, borderRadius: 2, border: '1px solid', borderColor: 'divider' }}>
      <Stack spacing={2}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            Therapy Fit v4 — Door &amp; Blacklist
          </Typography>
          {doorLabel && (
            <Chip
              label={`${doorFieldName}: ${doorLabel}`}
              color={String(doorLabel).toUpperCase().includes('2') ? 'warning' : 'success'}
              size="small"
            />
          )}
        </Box>

        {!isMissing(doorRationale) && (
          <Typography variant="body2" color="text.secondary">
            door_rationale: {typeof doorRationale === 'string' ? doorRationale : JSON.stringify(doorRationale)}
          </Typography>
        )}

        {falsifiedTokens.length > 0 && (
          <Alert severity="error" sx={{ borderRadius: 2 }}>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              PARP falsification gate tripped
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
              {falsifiedTokens.map((t) => (
                <Chip key={t} size="small" color="error" label={t} />
              ))}
            </Stack>
          </Alert>
        )}

        {!isMissing(parpGate) && falsifiedTokens.length === 0 && (
          <JsonDetails title="parp_falsification_gate" value={parpGate} />
        )}

        {(hasOlaparib || hasVismodegib) && (
          <Alert severity="warning" sx={{ borderRadius: 2 }}>
            {hasOlaparib && (
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                Olaparib is on the contraindicated blacklist (genotype falsification / PARP gate).
              </Typography>
            )}
            {hasVismodegib && (
              <Typography variant="body2" sx={{ fontWeight: 600, mt: hasOlaparib ? 0.75 : 0 }}>
                Vismodegib is blocked for Door-2 (contraindicated blacklist).
              </Typography>
            )}
          </Alert>
        )}

        {ranked.length > 0 && (
          <Box sx={{ overflowX: 'auto' }}>
            <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 700 }}>
              ranked_drugs ({ranked.length})
            </Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>#</TableCell>
                  <TableCell>Drug</TableCell>
                  {showAdmissibilityCol && <TableCell>adm</TableCell>}
                  {showV4Columns ? (
                    <>
                      <TableCell>bilinear_8d</TableCell>
                      <TableCell>composite</TableCell>
                      <TableCell>gate</TableCell>
                      <TableCell>pgx</TableCell>
                      <TableCell>engine</TableCell>
                      <TableCell>door</TableCell>
                    </>
                  ) : (
                    <>
                      <TableCell>Score</TableCell>
                      <TableCell>Note</TableCell>
                    </>
                  )}
                </TableRow>
              </TableHead>
              <TableBody>
                {ranked.slice(0, 12).map((d, i) => {
                  const adm = pickAdmissibilityVerdict(d);
                  return (
                  <TableRow key={`${drugName(d)}-${i}`}>
                    <TableCell>{i + 1}</TableCell>
                    <TableCell>{drugName(d)}</TableCell>
                    {showAdmissibilityCol && (
                      <TableCell>
                        {adm ? (
                          <Chip size="small" color={adm.color} label={adm.label} variant="outlined" />
                        ) : (
                          '—'
                        )}
                      </TableCell>
                    )}
                    {showV4Columns ? (
                      <>
                        <TableCell>{fmtScore(d?.bilinear_8d_score)}</TableCell>
                        <TableCell>{fmtScore(d?.composite_score)}</TableCell>
                        <TableCell>{isMissing(d?.gate_status) ? '—' : String(d.gate_status)}</TableCell>
                        <TableCell>{isMissing(d?.pgx_status) ? '—' : String(d.pgx_status)}</TableCell>
                        <TableCell>{isMissing(d?.scoring_engine_source) ? '—' : String(d.scoring_engine_source)}</TableCell>
                        <TableCell>{isMissing(d?.door) ? '—' : String(d.door)}</TableCell>
                      </>
                    ) : (
                      <>
                        <TableCell>
                          {fmtScore(
                            [d?.score, d?.efficacy_score, d?.confidence, d?.composite_score].find((v) => !isMissing(v)),
                          )}
                        </TableCell>
                        <TableCell>{d?.evidence_tier || d?.door || d?.action_label || '—'}</TableCell>
                      </>
                    )}
                  </TableRow>
                );
                })}
              </TableBody>
            </Table>
          </Box>
        )}

        {blacklist.length > 0 && (
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 700 }}>
              blacklisted drugs ({blacklist.length})
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {blacklist.map((entry, i) => {
                const name = drugName(entry);
                const reason = blacklistReason(entry);
                const hot = /olaparib|vismodegib/i.test(name);
                return (
                  <Chip
                    key={`${name}-${i}`}
                    label={reason ? `${name}: ${reason}` : name}
                    color={hot ? 'error' : 'default'}
                    variant={hot ? 'filled' : 'outlined'}
                    size="small"
                    sx={{ mb: 0.5 }}
                  />
                );
              })}
            </Stack>
          </Box>
        )}

        {showPillars && (
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 700 }}>
              RNA-dependent pillars
            </Typography>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
              <PillarCard name="pillar_e_v14" pillar={pillarV14} />
              <PillarCard name="pillar_e_v12" pillar={pillarV12} />
            </Stack>
          </Box>
        )}

        <Patient8dVector vector={patient8d} />

        {trajectory && (
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 700 }}>
              sae_next_hit_trajectory
            </Typography>
            {Array.isArray(trajectory) ? (
              <Stack spacing={0.75}>
                {trajectory.slice(0, 8).map((hit, i) => (
                  <Typography key={i} variant="body2" color="text.secondary">
                    {typeof hit === 'string'
                      ? hit
                      : hit?.label || hit?.gene || hit?.feature || JSON.stringify(hit)}
                  </Typography>
                ))}
              </Stack>
            ) : typeof trajectory === 'object' ? (
              <Typography variant="body2" component="pre" sx={{ m: 0, whiteSpace: 'pre-wrap', fontSize: 12 }}>
                {JSON.stringify(trajectory, null, 2)}
              </Typography>
            ) : (
              <Typography variant="body2">{String(trajectory)}</Typography>
            )}
          </Box>
        )}

        {artifactLockChips.length > 0 && (
          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 700 }}>
              artifact_locks (pinned SHA)
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {artifactLockChips.map((c) => (
                <Chip
                  key={c.key}
                  size="small"
                  variant="outlined"
                  label={`${c.label}: ${c.shortSha}`}
                  data-testid={`artifact-lock-${c.key.replace(/\s+/g, '-')}`}
                />
              ))}
            </Stack>
          </Box>
        )}

        <JsonDetails title="two_door_arbiter_receipt" value={arbiterReceipt} />
        <JsonDetails title="artifact_locks" value={artifactLocks} />
        <JsonDetails title="bilinear_decoder_receipt" value={decoderReceipt} />
      </Stack>
    </Paper>
  );
}
