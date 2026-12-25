/**
 * Tumor Board, Doctor Portal, 8D Bilinear Trial Ranker & Regimen Hazard API Helpers
 * =================================================================================
 * Modular extraction from `patientApi.js` for Tumor Board v2, 609-trial 8D bilinear
 * ranking, PATH-A matching, CA-125 kinetics, and CAR-T/ICI immunotherapy arbiter.
 */
import { AACR_RAG_API_MOUNTED, FEATURE_NOT_MOUNTED } from './featureFlags';
import { apiGet, apiPost } from './patientApi';

function firstDefined(...vals) {
  for (const v of vals) {
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return null;
}

/**
 * Map TherapyFit V4 patient_8d_vector → doctor-portal mechanism_vector keys only.
 * testedAxes includes ONLY axes whose source d1..d8 value is non-null.
 */
export function deriveDoctor8dVectorFromV4(v4Response, patientChart) {
  const vec = v4Response?.patient_8d_vector || {};
  const clamp = (v) => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    return Math.max(0, n);
  };
  const d1 = clamp(vec.d1_ddr_rs);
  const d2 = clamp(vec.d2_hibernation_sen);
  const d3 = clamp(vec.d3_rtk_egfr_addiction);
  const d4 = clamp(vec.d4_ras_raf_oncogenic);
  const d5 = clamp(vec.d5_io_effector);
  const d8 = clamp(vec.d8_angio_metabolic_safety);

  const mechanismVector = {};
  const testedAxes = [];
  if (d1 !== null) {
    mechanismVector.ddr = d1;
    mechanismVector.rss = d1;
    testedAxes.push('ddr', 'rss');
  }
  if (d2 !== null) {
    mechanismVector.efflux = d2;
    testedAxes.push('efflux');
  }
  if (d3 !== null) {
    mechanismVector.her2 = d3;
    testedAxes.push('her2');
  }
  if (d4 !== null) {
    mechanismVector.mapk = d4;
    mechanismVector.pi3k = d4;
    testedAxes.push('mapk', 'pi3k');
  }
  if (d5 !== null) {
    mechanismVector.io = d5;
    testedAxes.push('io');
  }
  if (d8 !== null) {
    mechanismVector.vegf = d8;
    testedAxes.push('vegf');
  }

  const germlineVariants = (patientChart?.germline_variants || [])
    .map((v) => ({
      gene: firstDefined(v.gene, v.hugo_gene_symbol),
      variant: firstDefined(v.variant, v.hgvs_p, v.hgvs_c, '') || '',
    }))
    .filter((v) => v.gene);

  return {
    mechanismVector,
    testedAxes: [...new Set(testedAxes)],
    germlineVariants,
    disease: firstDefined(
      patientChart?.cancer_type,
      patientChart?.disease?.type,
      patientChart?.disease,
      v4Response?.cancer_type,
      'hgsoc',
    ),
  };
}

/** POST /api/doctor/case-resolution */
export async function fetchDoctorCaseResolution({
  disease,
  mechanismVector,
  testedAxes,
  germlineVariants,
  locationState,
  counterfactualPatches,
  counterfactual_vector_patches,
  counterfactual_patches,
  ...options
} = {}) {
  const allowed = new Set(['ddr', 'mapk', 'pi3k', 'vegf', 'her2', 'io', 'efflux', 'rss']);
  const mechanism_vector = {};
  Object.entries(mechanismVector || {}).forEach(([k, v]) => {
    if (!allowed.has(k)) return;
    const n = Number(v);
    if (!Number.isFinite(n)) return;
    mechanism_vector[k] = n;
  });
  const rawPatches =
    counterfactual_vector_patches ??
    options.counterfactual_vector_patches ??
    counterfactualPatches ??
    counterfactual_patches ??
    options.counterfactual_patches ??
    null;

  let normalizedPatches = null;
  if (rawPatches == null) {
    normalizedPatches = null;
  } else if (Array.isArray(rawPatches)) {
    normalizedPatches = rawPatches;
  } else if (typeof rawPatches === 'object') {
    const entries = Object.entries(rawPatches);
    if (entries.length === 0) {
      normalizedPatches = null;
    } else if (
      entries.every(([, v]) => v && typeof v === 'object' && !Array.isArray(v))
    ) {
      normalizedPatches = entries.map(([, v]) => v);
    } else {
      normalizedPatches = [rawPatches];
    }
  }

  return apiPost('/api/doctor/case-resolution', {
    disease: disease || 'hgsoc',
    mechanism_vector,
    tested_axes: Array.isArray(testedAxes) ? testedAxes.filter((a) => allowed.has(a)) : [],
    germline_variants: germlineVariants || [],
    location_state: locationState || null,
    counterfactual_vector_patches: normalizedPatches,
  });
}

/** POST /api/patients/:id/tumor-board-decision */
export async function submitTumorBoardDecision(patientId, decisionPayload = {}) {
  const attending_physician = decisionPayload.attending_physician;
  const selected_therapy = decisionPayload.selected_therapy;
  const selected_trial_nct = decisionPayload.selected_trial_nct ?? null;
  const door_state = decisionPayload.door_state ?? decisionPayload.active_door_snapshot ?? null;
  const rationale = decisionPayload.rationale || decisionPayload.clinical_rationale || '';
  const ordered_tests = Array.isArray(decisionPayload.ordered_tests)
    ? decisionPayload.ordered_tests
    : Array.isArray(decisionPayload.ordered_assays)
      ? decisionPayload.ordered_assays
      : [];
  const pgx_clearance = decisionPayload.pgx_clearance || '';
  const consensus_status = decisionPayload.consensus_status || 'APPROVED_RUO';
  return apiPost(`/api/patients/${encodeURIComponent(patientId)}/tumor-board-decision`, {
    attending_physician,
    selected_therapy,
    selected_trials: selected_trial_nct
      ? [selected_trial_nct]
      : (decisionPayload.selected_trials || []),
    selected_trial_nct: selected_trial_nct || null,
    active_door_snapshot: door_state || null,
    door_state: door_state || null,
    clinical_rationale: rationale || null,
    rationale: rationale || null,
    ordered_assays: ordered_tests || [],
    ordered_tests: ordered_tests || [],
    pgx_clearance: pgx_clearance || null,
    consensus_status,
  });
}

/** GET /api/patients/:id/tumor-board-decisions */
export async function fetchTumorBoardDecisions(patientId) {
  return apiGet(`/api/patients/${encodeURIComponent(patientId)}/tumor-board-decisions`);
}

/** True for AK / PT-0041 personal portal patients (NYC ovarian eligibility checklist). */
export function isAyeshaPatient(patientId) {
  const id = String(patientId || '').trim().toLowerCase();
  if (!id) return false;
  return id === 'pt-0041' || id === 'ak' || id === 'ayesha' || id.includes('ayesha');
}

/**
 * POST /api/patients/:id/regimen-hazard
 * Matrix-driven S/P/E + bilateral Noisy-OR regimen kill hazard.
 */
export async function evaluatePatientRegimenHazard(
  patientId,
  { drugNames = [], regimenMode = 'combination', useSequenceSignal = true, mutations = null } = {},
) {
  if (!patientId) throw new Error('patientId required for regimen-hazard');
  const drug_names = (Array.isArray(drugNames) ? drugNames : [])
    .map((d) => String(d || '').trim())
    .filter(Boolean);
  const payload = {
    drug_names,
    regimen_mode: regimenMode || 'combination',
    use_sequence_signal: Boolean(useSequenceSignal),
  };
  if (Array.isArray(mutations)) {
    payload.mutations = mutations;
  }
  return apiPost(`/api/patients/${encodeURIComponent(patientId)}/regimen-hazard`, payload);
}

/**
 * POST /api/aacr_rag/trials_moa — 609-trial 8D bilinear ranker.
 * patient_8d MUST use canonical v2 keys (d1_ddr_rs … d8_angio_metabolic_safety).
 */
export async function fetchBilinearTrialsMoa({
  patient8d,
  disease = null,
  activeDoor = null,
  contraindicatedBlacklist = [],
  parpFalsified = false,
  v14Subgates = null,
  topK = 8,
} = {}) {
  const patient_8d = patient8d && typeof patient8d === 'object' ? patient8d : null;
  if (!patient_8d) throw new Error('patient_8d (canonical d1..d8) required for trials_moa');
  if (!AACR_RAG_API_MOUNTED) {
    return {
      status: FEATURE_NOT_MOUNTED,
      feature: 'aacr_rag/trials_moa',
      patient_8d,
      disease: disease || null,
      ranked: [],
      trials: { ranked: [] },
      ruo: true,
    };
  }
  const body = await apiPost('/api/aacr_rag/trials_moa', {
    patient_8d,
    disease: disease || null,
    active_door: activeDoor || null,
    contraindicated_blacklist: Array.isArray(contraindicatedBlacklist)
      ? contraindicatedBlacklist
      : [],
    parp_falsified: Boolean(parpFalsified),
    v14_subgates: v14Subgates || null,
    top_k: topK,
  });
  const ranked = Array.isArray(body?.trials?.ranked)
    ? body.trials.ranked
    : (Array.isArray(body?.trials) ? body.trials : []);
  return {
    ...body,
    ranked,
    engine: body?.trials?.engine || body?.engine || null,
    status: body?.trials?.status || body?.status || null,
  };
}

/**
 * POST /api/v1/trials/match_patient — PATH-A mechanism + SL-corroborated matches.
 */
export async function fetchPathATrialMatches({
  mutations = [],
  biomarkers = {},
  cancerType = null,
  topK = 6,
  enableSl = true,
} = {}) {
  const muts = (Array.isArray(mutations) ? mutations : [])
    .map((m) => String(m || '').trim())
    .filter(Boolean);
  const bios = {};
  if (biomarkers && typeof biomarkers === 'object') {
    Object.entries(biomarkers).forEach(([k, v]) => {
      if (v === null || v === undefined) return;
      if (typeof v === 'object') return;
      bios[k] = String(v);
    });
  }
  return apiPost('/api/v1/trials/match_patient', {
    mutations: muts,
    biomarkers: bios,
    cancer_type: cancerType || null,
    top_k: topK,
    enable_sl: Boolean(enableSl),
  });
}

/** GET /api/patient/ca125/history/:id */
export async function fetchPatientCa125History(patientId) {
  if (!patientId) throw new Error('patientId required for CA-125 history');
  return apiGet(`/api/patient/ca125/history/${encodeURIComponent(patientId)}`);
}

/** POST /api/patient/ca125/record/:id?value=&date= */
export async function recordPatientCa125Draw(patientId, { value, date } = {}) {
  if (!patientId) throw new Error('patientId required for CA-125 record');
  if (value === null || value === undefined || value === '') {
    throw new Error('CA-125 value required');
  }
  const qs = new URLSearchParams({
    value: String(value),
    date: String(date || new Date().toISOString().slice(0, 10)),
  });
  return apiPost(
    `/api/patient/ca125/record/${encodeURIComponent(patientId)}?${qs.toString()}`,
    {},
  );
}

/** POST /api/immunotherapy/arbiter/score — 3-compartment CAR-T / ICI arbiter (frozen v3). */
export async function scoreImmunotherapyArbiter(payload = {}) {
  return apiPost('/api/immunotherapy/arbiter/score', payload);
}

/** Split combination labels into atomic drug tokens (strip parenthetical gate/code annotations). */
export function splitRegimenDrugTokens(label) {
  return String(label || '')
    .replace(/\s*\([^)]*\)/g, '')
    .split(/\s*[+/]\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Top 1–2 ranked_drugs → atomic drug name list for regimen-hazard sandbox. */
export function deriveDefaultRegimenDrugNames(v4Result, maxRanked = 2) {
  const ranked = Array.isArray(v4Result?.ranked_drugs) ? v4Result.ranked_drugs : [];
  const names = [];
  for (const d of ranked.slice(0, maxRanked)) {
    const label = firstDefined(d?.drug_name, d?.drug, d?.name, '');
    for (const tok of splitRegimenDrugTokens(label)) {
      if (!names.some((n) => n.toLowerCase() === tok.toLowerCase())) names.push(tok);
    }
  }
  return names;
}

/** Extract parp_falsified boolean from Therapy Fit v4 response (no invention). */
export function extractParpFalsified(v4Result) {
  const gate = v4Result?.parp_falsification_gate;
  if (gate === true) return true;
  if (gate && typeof gate === 'object') {
    if (gate.falsified === true || gate.tripped === true) return true;
  }
  const s = String(gate || '').toUpperCase();
  return s.includes('FALSIF');
}

/** Normalize blacklist array of drug names from v4. */
export function extractContraindicatedBlacklist(v4Result) {
  const raw =
    v4Result?.contraindicated_blacklist
    || v4Result?.blacklisted_drugs
    || [];
  const list = Array.isArray(raw) ? raw : Object.values(raw || {});
  return list
    .map((x) => (typeof x === 'string' ? x : (x?.drug_name || x?.drug || x?.name || '')))
    .map((s) => String(s || '').trim())
    .filter(Boolean);
}

