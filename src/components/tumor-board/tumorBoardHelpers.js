export function drugName(entry) {
  if (!entry) return '';
  if (typeof entry === 'string') return entry;
  return entry.drug_name || entry.drug || entry.name || '';
}

/** Flatten chart.diagnosis object/string into a human label (never "[object Object]"). */
export function extractDiagnosisLabel(chart) {
  if (!chart) return '';
  if (typeof chart.diagnosis === 'string') return chart.diagnosis;
  return chart.diagnosis?.primary || chart.cancer_type || chart.disease || '';
}

export function blacklistSet(v4Data) {
  const raw =
    v4Data?.blacklisted_drugs ||
    v4Data?.contraindicated_blacklist ||
    v4Data?.therapy_fit_v4?.blacklisted_drugs ||
    [];
  const list = Array.isArray(raw) ? raw : Object.values(raw || {});
  const set = new Set();
  list.forEach((x) => {
    const n = drugName(x).toLowerCase();
    if (n) set.add(n);
  });
  return set;
}

export function defaultTherapy(v4Data) {
  const ranked = v4Data?.ranked_drugs || v4Data?.therapy_fit_v4?.ranked_drugs || [];
  const blocked = blacklistSet(v4Data);
  for (const row of Array.isArray(ranked) ? ranked : []) {
    const name = drugName(row);
    if (name && !blocked.has(name.toLowerCase())) return name;
  }
  const first = Array.isArray(ranked) ? ranked[0] : null;
  return first?.drug_name || first?.drug || first?.name || '';
}

export function doorStateFromV4(v4Data) {
  return (
    v4Data?.active_door?.door ||
    v4Data?.active_door ||
    v4Data?.door_state ||
    v4Data?.therapy_fit_v4?.active_door ||
    ''
  );
}

export function normalizeHistory(body) {
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.decisions)) return body.decisions;
  if (Array.isArray(body?.items)) return body.items;
  return [];
}

export function buildMtbPacket(fields) {
  return buildClinicalMtbPacketMarkdown(fields);
}

function fmtHazardNum(v) {
  if (v == null || v === '') return '—';
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  return n.toFixed(4);
}

/**
 * Deterministic Clinical MTB Packet — ONLY live backend-verified fields.
 * Used by Copy / Download in Tab 5 Sign-Off.
 */
export function buildClinicalMtbPacketMarkdown(fields = {}) {
  const {
    patientId,
    attending,
    therapy,
    trialNct,
    door,
    rationale,
    orderedTests,
    pgxClearance,
    status,
    patientChart,
    v4Data,
    regimenHazardResult,
    bilinearTrials,
    pathATrials,
    selectedTrialsForMtb,
    decisions,
    decision,
  } = fields;

  // Accept snake_case decision object in addition to top-level args.
  const decisionObj = decision && typeof decision === 'object' ? decision : {};
  const attendingResolved = attending
    || decisionObj.attending_physician
    || decisionObj.attending
    || '';
  const therapyResolved = therapy
    || decisionObj.selected_therapy
    || decisionObj.therapy
    || '';
  const trialNctResolved = trialNct
    || decisionObj.selected_trial_nct
    || decisionObj.trial_nct
    || decisionObj.trialNct
    || '';
  const rationaleResolved = rationale
    || decisionObj.rationale
    || '';
  const statusResolved = status
    || decisionObj.consensus_status
    || decisionObj.status
    || '';
  const doorResolved = door
    || decisionObj.door_state
    || decisionObj.door
    || '';

  const diagnosis = extractDiagnosisLabel(patientChart) || '—';
  const mrn = patientChart?.mrn || patientChart?.MRN || '—';
  const name = patientChart?.name || patientChart?.full_name || patientChart?.initials || '—';
  const stage = patientChart?.stage || patientChart?.stage_info?.stage || patientChart?.diagnosis?.stage || '—';

  const fmtMut = (m) => {
    if (typeof m === 'string') return m;
    const g = m?.gene || '';
    const h = m?.hgvs_p || m?.variant || m?.protein_change || '';
    return [g, h].filter(Boolean).join(' ') || JSON.stringify(m);
  };

  const somaticRaw = []
    .concat(patientChart?.somatic_mutations || [])
    .concat(patientChart?.tumor_context?.somatic_mutations || [])
    .concat(patientChart?.mutations || []);
  const germlineRaw = patientChart?.germline_variants || [];
  const somatic = [...new Set(somaticRaw.map(fmtMut).filter(Boolean))];
  const germline = [...new Set(germlineRaw.map(fmtMut).filter(Boolean))];

  const vec = v4Data?.patient_8d_vector || {};
  const axisLines = [
    'd1_ddr_rs',
    'd2_hibernation_sen',
    'd3_rtk_egfr_addiction',
    'd4_ras_raf_oncogenic',
    'd5_io_effector',
    'd6_stroma_myeloid_barrier',
    'd7_surface_adc_payload',
    'd8_angio_metabolic_safety',
  ].map((k) => `- ${k}: ${vec[k] ?? '—'}`);

  const ranked = Array.isArray(v4Data?.ranked_drugs) ? v4Data.ranked_drugs : [];
  const blocked = Array.isArray(v4Data?.blacklisted_drugs)
    ? v4Data.blacklisted_drugs
    : (Array.isArray(v4Data?.contraindicated_blacklist) ? v4Data.contraindicated_blacklist : []);
  const activeDoor = doorStateFromV4(v4Data) || doorResolved || '—';
  const parpGate = v4Data?.parp_falsification_gate;
  const locks = v4Data?.artifact_locks || {};
  const receipt = v4Data?.bilinear_decoder_receipt || {};
  const decoderSha =
    locks['crispro_8d_bilinear_decoder_v2.json']
    || locks.decoder_artifact_sha256
    || locks.decoder_sha256
    || receipt.decoder_sha256
    || receipt.artifact_sha256
    || v4Data?.decoder_artifact_sha256
    || v4Data?.decoder_sha
    || v4Data?.provenance?.decoder_artifact_sha256
    || v4Data?.provenance?.decoder_sha
    || v4Data?.engine_version
    || v4Data?.scoring_engine_source
    || '—';

  const hazard = regimenHazardResult?.regimen_hazard || {};
  const bilinearRanked = Array.isArray(bilinearTrials?.ranked)
    ? bilinearTrials.ranked
    : (Array.isArray(bilinearTrials?.trials?.ranked) ? bilinearTrials.trials.ranked : []);
  const pathMatches = Array.isArray(pathATrials?.matches) ? pathATrials.matches : [];
  const queued = Array.isArray(selectedTrialsForMtb) ? selectedTrialsForMtb : [];
  const decisionRows = Array.isArray(decisions) ? decisions : normalizeHistory(decisions);

  const evidencePmids = []
    .concat(v4Data?.evidence_pmids || [])
    .concat(patientChart?.evidence_pmids || []);
  const evidenceNcts = []
    .concat(queued)
    .concat(bilinearRanked.map((t) => t.nct_id || t.trial_id).filter(Boolean))
    .concat(pathMatches.map((t) => t.trial_id || t.nct_id).filter(Boolean));

  return [
    '# Clinical Molecular Tumor Board Packet (RUO)',
    '',
    '**Research Use Only.** Not for clinical decision-making without physician review.',
    '',
    '## Demographics',
    `- Patient ID: ${patientId || '—'}`,
    `- Name / Initials: ${name}`,
    `- MRN: ${mrn}`,
    `- Diagnosis: ${diagnosis}`,
    `- Stage: ${stage}`,
    '',
    '## Somatic variants',
    ...(somatic.length ? somatic.slice(0, 40).map((m) => `- ${m}`) : ['- (none recorded)']),
    '',
    '## Germline variants',
    ...(germline.length ? germline.slice(0, 20).map((m) => `- ${m}`) : ['- (none recorded)']),
    '',
    '## Two-Door / PARP gate',
    `- active_door: ${typeof activeDoor === 'object' ? (activeDoor?.door || JSON.stringify(activeDoor)) : activeDoor}`,
    `- parp_falsification_gate: ${
      parpGate == null ? '—' : (typeof parpGate === 'object' ? JSON.stringify(parpGate) : String(parpGate))
    }`,
    `- decoder / engine: ${decoderSha}`,
    '',
    '## 8D patient vector (d1..d8)',
    ...axisLines,
    '',
    '## Ranked drugs (Therapy Fit v4)',
    ...(ranked.length
      ? ranked.slice(0, 15).map((d, i) => `- ${i + 1}. ${drugName(d)}${d.score != null ? ` (score=${d.score})` : ''}`)
      : ['- (none)']),
    '',
    '## Blacklisted / contraindicated',
    ...(blocked.length
      ? blocked.map((d) => `- ${typeof d === 'string' ? d : drugName(d)}`)
      : ['- (none)']),
    '',
    '## Bilateral Noisy-OR regimen hazard',
    `- assessed: ${hazard.assessed ?? '—'}`,
    `- p_kill: ${fmtHazardNum(hazard.p_kill)}`,
    `- h_plus: ${fmtHazardNum(hazard.h_plus)}`,
    `- h_minus: ${fmtHazardNum(hazard.h_minus)}`,
    `- g_contra: ${fmtHazardNum(hazard.g_contra)}`,
    `- drugs: ${(regimenHazardResult?.drug_names || hazard.selected_drugs || []).join(', ') || '—'}`,
    '',
    '## Ranked moa_609 bilinear trials',
    ...(bilinearRanked.length
      ? bilinearRanked.slice(0, 12).map((t) => `- ${t.nct_id || t.trial_id}: ${t.title || ''} (match_score=${t.match_score ?? '—'})`)
      : ['- (none)']),
    '',
    '## PATH-A / SL-corroborated trials',
    ...(pathMatches.length
      ? pathMatches.slice(0, 12).map((t) => `- ${t.trial_id || t.nct_id}: fit=${t.fit_score ?? '—'}; SL=${t.sl_corroborated === true ? 'yes' : 'no'}`)
      : ['- (none)']),
    '',
    '## Queued for MTB sign-off',
    ...(queued.length ? queued.map((n) => `- ${n}`) : ['- (none)']),
    '',
    '## PGx / CPIC',
    `- ${pgxClearance || '—'}`,
    '',
    '## Evidence anchors (PMID / NCT from live payloads)',
    `- PMIDs: ${evidencePmids.length ? [...new Set(evidencePmids)].slice(0, 20).join(', ') : '—'}`,
    `- NCTs: ${evidenceNcts.length ? [...new Set(evidenceNcts)].slice(0, 20).join(', ') : '—'}`,
    '',
    '## Sign-off draft',
    `- Attending: ${attendingResolved || '—'}`,
    `- Consensus: ${statusResolved || '—'}`,
    `- Selected therapy: ${therapyResolved || '—'}`,
    `- Selected trial NCT: ${trialNctResolved || '—'}`,
    `- Door state: ${doorResolved || activeDoor || '—'}`,
    '',
    '## Rationale',
    rationaleResolved || '—',
    '',
    '## Ordered tests',
    ...(orderedTests?.length ? orderedTests.map((t) => `- ${t}`) : ['- (none)']),
    '',
    '## Prior signed decisions',
    ...(decisionRows.length
      ? decisionRows.slice(0, 10).map((r) => `- ${r.decision_id || r.timestamp || '—'}: ${r.selected_therapy || r.therapy || '—'} (${r.consensus_status || r.status || '—'})`)
      : ['- (none loaded)']),
    '',
    '---',
    '_Research Use Only (RUO). Generated from CrisPRO Clinical MTB Sign-Off — backend-verified fields only._',
  ].join('\n');
}
