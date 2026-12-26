/**
 * Shared patient/roster API helpers for EMR roster, chart, triage overview and tumor board.
 * All endpoints use `${API_ROOT}/api/...` so an empty API_ROOT goes through the Vite proxy.
 *
 * No values are fabricated: fields the backend does not return stay null/undefined.
 * Null biomarkers are never coerced to 0.
 */
import { API_ROOT } from './apiConfig';
import { AACR_RAG_API_MOUNTED, FEATURE_NOT_MOUNTED } from './featureFlags';
import {
  TERMINAL_U1_MUTATION_OPTIONAL_KEYS,
  copyPresentFields,
  TERMINAL_U1_ARCHETYPE_PRESETS,
} from './terminalU1Archetypes';

export { TERMINAL_U1_ARCHETYPE_PRESETS };

export const DEFAULT_PATIENT_ID = 'PT-0041';

const MSI_ALLOWED = new Set(['MSS', 'MSI-H', 'MSI-L', 'Unknown']);

async function readJson(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function errorFromBody(res, body) {
  const detail = body?.detail || body?.message || body?.error;
  const msg = typeof detail === 'string' ? detail : detail ? JSON.stringify(detail) : '';
  return new Error(msg || `HTTP ${res.status}`);
}

export async function apiGet(path, init = {}) {
  const res = await fetch(`${API_ROOT}${path}`, { ...init, headers: { Accept: 'application/json', ...(init.headers || {}) } });
  const body = await readJson(res);
  if (!res.ok) throw errorFromBody(res, body);
  return body;
}

export async function apiPost(path, payload, init = {}) {
  const { method: initMethod, headers: initHeaders, ...restInit } = init;
  const res = await fetch(`${API_ROOT}${path}`, {
    ...restInit,
    method: initMethod || 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(initHeaders || {}) },
    body: JSON.stringify(payload ?? {}),
  });
  const body = await readJson(res);
  if (!res.ok) throw errorFromBody(res, body);
  return body;
}

export async function apiPut(path, payload, init = {}) {
  const res = await fetch(`${API_ROOT}${path}`, {
    method: 'PUT',
    ...init,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(init.headers || {}) },
    body: JSON.stringify(payload ?? {}),
  });
  const body = await readJson(res);
  if (!res.ok) throw errorFromBody(res, body);
  return body;
}

function firstDefined(...vals) {
  for (const v of vals) {
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return null;
}

/** Normalize a patient / triage row from either /api/patients or /api/population/triage_list. */
export function normalizePatientRow(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = firstDefined(raw.patient_id, raw.patientId, raw.id, raw.mrn);
  if (!id) return null;
  const demographics = raw.demographics || {};
  const diagnosis = raw.diagnosis || {};
  const demoName = `${demographics.first_name || ''} ${demographics.last_name || ''}`.trim();
  return {
    id: String(id),
    name: firstDefined(raw.full_name, raw.name, raw.patient_name, demographics.name, demoName, String(id)),
    mrn: firstDefined(raw.mrn),
    cancerType: firstDefined(raw.cancer_type, raw.disease, diagnosis.primary, raw.diagnosis_primary),
    stage: firstDefined(raw.stage, diagnosis.stage),
    triageAlert: firstDefined(raw.triage_alert, raw.alert, raw.triage_reason),
    priority: firstDefined(raw.priority, raw.triage_priority, raw.risk_level, raw.risk),
    raw,
  };
}

function unwrapList(body, keys) {
  if (Array.isArray(body)) return body;
  if (!body || typeof body !== 'object') return [];
  for (const k of keys) {
    if (Array.isArray(body[k])) return body[k];
  }
  return [];
}

export async function fetchPatientRoster() {
  let patients = [];
  let patientsError = null;
  try {
    const body = await apiGet('/api/patients');
    patients = unwrapList(body, ['patients', 'data']).map(normalizePatientRow).filter(Boolean);
  } catch (e) {
    patientsError = e;
  }

  let triage = [];
  let triageError = null;
  try {
    const body = await apiGet('/api/population/triage_list');
    triage = unwrapList(body, ['data', 'patients', 'triage']).map(normalizePatientRow).filter(Boolean);
  } catch (e) {
    triageError = e;
  }

  const byId = new Map();
  patients.forEach((p) => byId.set(p.id, p));
  triage.forEach((t) => {
    const existing = byId.get(t.id);
    if (!existing) {
      byId.set(t.id, t);
      return;
    }
    byId.set(t.id, {
      ...existing,
      triageAlert: existing.triageAlert ?? t.triageAlert,
      priority: existing.priority ?? t.priority,
    });
  });

  const roster = Array.from(byId.values());
  const error = roster.length === 0 ? patientsError || triageError : null;
  return { roster, triage, patientsError, triageError, error };
}

export async function createPatient({ fullName, cancerType, stage, mrn }) {
  const payload = {
    full_name: fullName,
    cancer_type: cancerType || undefined,
    disease: cancerType || undefined,
    stage: stage || undefined,
  };
  if (mrn) payload.mrn = mrn;
  const body = await apiPost('/api/patients', payload);
  const created = body?.patient || body?.data || body || {};
  const id = firstDefined(created.patient_id, created.id, body?.patient_id, body?.id);
  if (!id) throw new Error('Patient created but the server returned no patient_id.');
  return { id: String(id), body };
}

/** GET /api/patients/:id → { success, data } (chart) */
export async function fetchPatientChart(patientId) {
  const body = await apiGet(`/api/patients/${encodeURIComponent(patientId)}`);
  if (body && body.success === false) {
    throw new Error(body.message || body.error || 'Patient not found');
  }
  const data = body?.data || body?.patient || body;
  if (!data || typeof data !== 'object') throw new Error('Patient response is empty.');
  return { ...data, patientId: firstDefined(data.patient_id, data.id, patientId) };
}

export const PRIORITY_COLOR = (priority) => {
  const p = String(priority ?? '').toLowerCase();
  if (!p) return 'default';
  if (/(high|critical|urgent|red)/.test(p)) return 'error';
  if (/(med|moderate|amber|yellow)/.test(p)) return 'warning';
  if (/(low|green|routine)/.test(p)) return 'success';
  return 'default';
};

/** Normalize disease labels to TherapyFitV4Request.cancer_type enums. */
export function normalizeCancerType(raw) {
  const s = String(raw || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (!s) return 'hgsoc';
  if (/(^hgsoc$|ovarian_cancer_hgs|ovarian_hgs|high_grade_serous|ovarian)/.test(s)) return 'hgsoc';
  if (/(^crc$|colorectal|colon)/.test(s)) return 'crc';
  if (/breast|tnbc|her2/.test(s)) return 'breast';
  if (/lung|nsclc|sclc/.test(s)) return 'lung';
  if (/melanoma/.test(s)) return 'melanoma';
  if (/prostate/.test(s)) return 'prostate';
  if (/pancrea/.test(s)) return 'pancreatic';
  if (/myeloma|mm\b/.test(s)) return 'multiple_myeloma';
  return s;
}

function mutationToken(m) {
  if (!m) return null;
  if (typeof m === 'string') {
    const t = m.trim();
    return t || null;
  }
  const gene = firstDefined(m.gene, m.hugo_gene_symbol, m.symbol);
  if (!gene) return null;
  const hgvs = firstDefined(m.hgvs_p, m.protein_change, m.hgvs_c, m.hgvs, m.variant);
  return hgvs ? `${gene} ${hgvs}` : String(gene);
}

function collectMutationObjects(chart) {
  const lists = [
    chart?.mutations,
    chart?.tumor_context?.somatic_mutations,
    chart?.germline_variants,
    chart?.germline?.mutations,
    chart?.therapy_fit_v4_input?.tier1_dna?.mutations,
  ];
  const out = [];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const m of list) {
      if (m == null) continue;
      if (typeof m === 'string') {
        const gene = m.trim().split(/\s+/)[0];
        if (gene) out.push({ gene, hgvs_p: m.trim().slice(gene.length).trim() || undefined, _token: m.trim() });
        continue;
      }
      if (typeof m === 'object') out.push(m);
    }
  }
  return out;
}

function geneFlagsFromMutations(mutations) {
  const genes = new Set(
    mutations
      .map((m) => String(firstDefined(m.gene, m.hugo_gene_symbol, typeof m === 'string' ? m.split(/\s+/)[0] : '') || '').toUpperCase())
      .filter(Boolean),
  );
  const has = (...names) => names.some((n) => genes.has(n));
  const flags = {};
  if (has('TP53')) flags.tp53_mut = true;
  if (has('KRAS')) flags.kras_mut = true;
  if (has('BRAF')) flags.braf_mut = true;
  if (has('PIK3CA')) flags.pik3ca_mut = true;
  if (has('BRCA1')) flags.brca1_mut = true;
  if (has('BRCA2')) flags.brca2_mut = true;
  if (!has('BRCA1', 'BRCA2') && genes.size > 0) flags.brca_wt = true;
  return flags;
}

function normalizeMsi(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const s = String(raw).trim();
  const upper = s.toUpperCase().replace(/\s+/g, '-');
  if (MSI_ALLOWED.has(s)) return s;
  if (MSI_ALLOWED.has(upper)) return upper;
  if (/^msi[_-]?h(igh)?$/i.test(s) || s.toLowerCase() === 'high') return 'MSI-H';
  if (/^msi[_-]?l(ow)?$/i.test(s) || s.toLowerCase() === 'low') return 'MSI-L';
  if (/^mss$/i.test(s) || s.toLowerCase() === 'stable') return 'MSS';
  if (/unknown/i.test(s)) return 'Unknown';
  return null;
}

function asNumberOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function stringifyBiomarkerValue(v) {
  if (v === null || v === undefined || v === '') return null;
  return String(v);
}

/**
 * Always returns a valid TherapyFitV4Request:
 * { patient_id, cancer_type, stage, tier1_dna, tier2_rna, tier3_kinetics }
 * Overlays chart.tumor_context / mutations / biomarkers onto any existing therapy_fit_v4_input.
 * Never coerces null/undefined biomarkers to 0.
 * Preserves TERMINAL U1 v2 mutation + tier1_dna fields when present.
 */
export function buildTherapyFitV4Request(chart, patientId) {
  const pid = firstDefined(patientId, chart?.patientId, chart?.patient_id, chart?.id);
  const existing = chart?.therapy_fit_v4_input && typeof chart.therapy_fit_v4_input === 'object'
    ? chart.therapy_fit_v4_input
    : {};
  const tumor = chart?.tumor_context || {};
  const biomarkers = { ...(chart?.biomarkers || {}) };
  const mutationObjs = collectMutationObjects(chart);
  const mutationTokens = [];
  const seenTok = new Set();
  for (const m of mutationObjs) {
    const tok = m._token || mutationToken(m);
    if (!tok || seenTok.has(tok)) continue;
    seenTok.add(tok);
    mutationTokens.push(tok);
  }

  const existingTier1 = existing.tier1_dna && typeof existing.tier1_dna === 'object' ? { ...existing.tier1_dna } : {};
  const existingMuts = Array.isArray(existingTier1.mutations) ? existingTier1.mutations : [];
  // Prefer structured objects when available; preserve TERMINAL U1 v2 fields (no fabricated defaults).
  const structuredMuts = mutationObjs
    .filter((m) => typeof m === 'object' && !m._token)
    .map((m) => {
      const base = {
        gene: firstDefined(m.gene, m.hugo_gene_symbol),
        hgvs_p: firstDefined(m.hgvs_p, m.protein_change) || undefined,
        hgvs_c: firstDefined(m.hgvs_c) || undefined,
        variant_type: firstDefined(m.variant_type) || undefined,
        chrom: firstDefined(m.chrom, m.chromosome) || undefined,
        pos: firstDefined(m.pos, m.start_position) || undefined,
        ref: firstDefined(m.ref, m.reference_allele) || undefined,
        alt: firstDefined(m.alt, m.tumor_seq_allele2) || undefined,
      };
      Object.assign(base, copyPresentFields(m, TERMINAL_U1_MUTATION_OPTIONAL_KEYS));
      // Drop undefined core keys for a clean payload
      Object.keys(base).forEach((k) => {
        if (base[k] === undefined) delete base[k];
      });
      return base;
    })
    .filter((m) => m.gene);

  let mutations;
  if (structuredMuts.length > 0) {
    mutations = structuredMuts;
  } else if (mutationTokens.length > 0) {
    mutations = mutationTokens;
  } else {
    mutations = existingMuts;
  }

  const flags = geneFlagsFromMutations(
    structuredMuts.length > 0
      ? structuredMuts
      : mutationTokens.map((t) => ({ gene: String(t).split(/\s+/)[0] })),
  );

  const hrdScore = asNumberOrNull(
    firstDefined(tumor.hrd_score, biomarkers.hrd_score, biomarkers.HRD, existingTier1.hrd_score),
  );
  const tmbScore = asNumberOrNull(
    firstDefined(tumor.tmb_score, tumor.tmb, biomarkers.tmb_score, biomarkers.tmb, biomarkers.TMB, existingTier1.tmb_score),
  );
  const msiStatus = normalizeMsi(
    firstDefined(tumor.msi_status, biomarkers.msi_status, biomarkers.MSI, biomarkers.msi, existingTier1.msi_status),
  );

  const pgxSrc = firstDefined(biomarkers.pgx, chart?.pgx, existingTier1.pgx) || {};
  const dpyd = firstDefined(pgxSrc.dpyd, pgxSrc.DPYD, biomarkers.DPYD, biomarkers.dpyd);
  const ugt1a1 = firstDefined(pgxSrc.ugt1a1, pgxSrc.UGT1A1, biomarkers.UGT1A1, biomarkers.ugt1a1);
  const pgx = {};
  if (dpyd !== null && dpyd !== undefined && dpyd !== '') pgx.dpyd = String(dpyd);
  else if (Object.prototype.hasOwnProperty.call(pgxSrc, 'dpyd') && pgxSrc.dpyd == null) pgx.dpyd = null;
  if (ugt1a1 !== null && ugt1a1 !== undefined && ugt1a1 !== '') pgx.ugt1a1 = String(ugt1a1);
  else if (Object.prototype.hasOwnProperty.call(pgxSrc, 'ugt1a1') && pgxSrc.ugt1a1 == null) pgx.ugt1a1 = null;

  const tier1Extras = copyPresentFields(
    { ...existingTier1, ...tumor, ...biomarkers },
    [
      'tumor_purity',
      'seq_scores',
      's3_score',
      'ccne1_amp',
      'ccne1_cn',
      'mbd4_lof',
      'arid1a_lof',
      'pten_loss',
      'erbb2_amp_or_mut',
      'nras_mut',
      'cna',
    ],
  );
  // Prefer explicit chart/tumor values over stale existing when present
  for (const k of Object.keys(tier1Extras)) {
    const preferred = firstDefined(tumor[k], biomarkers[k], existingTier1[k]);
    if (preferred !== null && preferred !== undefined) tier1Extras[k] = preferred;
  }

  const tier1_dna = {
    ...existingTier1,
    ...tier1Extras,
    mutations,
    hrd_score: hrdScore,
    tmb_score: tmbScore,
    msi_status: msiStatus || existingTier1.msi_status || 'Unknown',
    ...flags,
  };
  if (Object.keys(pgx).length > 0 || existingTier1.pgx) {
    tier1_dna.pgx = { ...(existingTier1.pgx || {}), ...pgx };
  }

  const existingTier2 = existing.tier2_rna && typeof existing.tier2_rna === 'object' ? { ...existing.tier2_rna } : {};
  const rna = firstDefined(chart?.rna_expression, tumor.rna_expression, biomarkers.rna_expression);
  const tier2_rna = { ...existingTier2 };
  if (rna !== null && rna !== undefined) {
    if (typeof rna === 'object') Object.assign(tier2_rna, rna);
    else tier2_rna.expression = rna;
  }

  const existingTier3 = existing.tier3_kinetics && typeof existing.tier3_kinetics === 'object'
    ? { ...existing.tier3_kinetics }
    : {};
  const kelim = asNumberOrNull(
    firstDefined(biomarkers.kelim, biomarkers.KELIM, tumor.kelim, existingTier3.kelim_k),
  );
  const ca125Series = firstDefined(chart?.ca125_history, biomarkers.ca125_history, existingTier3.ca125_series);
  const tier3_kinetics = { ...existingTier3 };
  if (kelim !== null) tier3_kinetics.kelim_k = kelim;
  else if (!Object.prototype.hasOwnProperty.call(tier3_kinetics, 'kelim_k')) tier3_kinetics.kelim_k = null;
  if (Array.isArray(ca125Series)) tier3_kinetics.ca125_series = ca125Series;

  const cancerType = normalizeCancerType(
    firstDefined(
      existing.cancer_type,
      chart?.cancer_type,
      chart?.therapy_fit_v4_input?.cancer_type,
      chart?.diagnosis?.primary,
      chart?.disease?.type,
      chart?.disease,
    ),
  );
  const stage = String(
    firstDefined(existing.stage, chart?.stage, chart?.diagnosis?.stage, chart?.disease?.stage, 'unknown') || 'unknown',
  );

  return {
    patient_id: pid,
    cancer_type: cancerType,
    stage,
    tier1_dna,
    tier2_rna,
    tier3_kinetics,
  };
}

export async function scoreTherapyFitV4(request) {
  return apiPost('/api/v1/therapy-fit/score', request);
}

/** POST /api/ayesha/therapy-fit/v4/score (AK / e614 canonical v4 contract). */
export async function scoreAyeshaTherapyFitV4(request) {
  return apiPost('/api/ayesha/therapy-fit/v4/score', request);
}

/** Door-2 universal 4-inequality admissibility (door2_empirical_admissibility_v1.json). */
export async function evaluateCompoundAdmissibility(compound) {
  return apiPost('/api/v1/therapy-fit/admissibility', { compound });
}

/** Rank 609-trial catalog by signed 8D bilinear match (RUO). */
export async function rankTrials609(request) {
  return apiPost('/api/v1/therapy-fit/trials/rank-609', request);
}

/**
 * Build MatchPatientRequest for POST /api/v1/trials/match_patient.
 * mutations: string tokens like "GENE hgvs"; biomarkers: Record<string,string> (omit nulls).
 */
export function buildMatchPatientRequest(chart, { topK = 10 } = {}) {
  const mutationObjs = collectMutationObjects(chart);
  const mutations = [];
  const seen = new Set();
  for (const m of mutationObjs) {
    const tok = m._token || mutationToken(m);
    if (!tok || seen.has(tok)) continue;
    seen.add(tok);
    mutations.push(tok);
  }

  const tumor = chart?.tumor_context || {};
  const bio = chart?.biomarkers || {};
  const tier1 = chart?.therapy_fit_v4_input?.tier1_dna || {};
  const biomarkers = {};
  const setBio = (key, ...vals) => {
    const v = firstDefined(...vals);
    const s = stringifyBiomarkerValue(v);
    if (s !== null) biomarkers[key] = s;
  };
  setBio('MSI', bio.MSI, bio.msi_status, bio.msi, tumor.msi_status, tier1.msi_status);
  setBio('HRD', bio.HRD, bio.hrd_score, tumor.hrd_score, tier1.hrd_score);
  setBio('TMB', bio.TMB, bio.tmb, bio.tmb_score, tumor.tmb, tumor.tmb_score, tier1.tmb_score);
  setBio('PD_L1', bio.PD_L1, bio.pd_l1, bio.pdl1, tumor.pd_l1?.cps, tumor.pd_l1);
  setBio('DPYD', bio.DPYD, bio.dpyd, bio.pgx?.dpyd, chart?.pgx?.dpyd, tier1.pgx?.dpyd);
  setBio('KELIM', bio.KELIM, bio.kelim, tumor.kelim);

  const cancer_type = normalizeCancerType(
    firstDefined(
      chart?.cancer_type,
      chart?.therapy_fit_v4_input?.cancer_type,
      chart?.diagnosis?.primary,
      chart?.disease?.type,
      chart?.disease,
    ),
  );

  return {
    mutations,
    biomarkers,
    cancer_type: cancer_type || null,
    top_k: topK,
    enable_sl: true,
  };
}

/** Normalize a trial row from match_patient or vector-search into a common shape. */
export function normalizeTrialMatch(row) {
  if (!row || typeof row !== 'object') return null;
  const nct_id = firstDefined(row.nct_id, row.trial_id, row.nctId, row.id);
  if (!nct_id && !row.title && !row.brief_title) return null;
  const match_score = row.match_score ?? null;
  const fit_score = row.fit_score ?? null;
  return {
    ...row,
    nct_id: nct_id || null,
    trial_id: row.trial_id ?? (nct_id || null),
    title: firstDefined(row.title, row.brief_title, nct_id) || null,
    match_score: match_score !== null && match_score !== undefined ? match_score : (fit_score ?? null),
    fit_score: fit_score ?? null,
    base_dot: row.base_dot ?? null,
    orthogonal_subgate_dot: row.orthogonal_subgate_dot ?? null,
    sl_corroborated: typeof row.sl_corroborated === 'boolean' ? row.sl_corroborated : null,
    status: firstDefined(row.status, row.overall_status),
    primary_moa: row.primary_moa ?? null,
    mechanism_rationale: row.mechanism_rationale ?? null,
    door_category: row.door_category ?? null,
  };
}

export function unwrapTrials(body) {
  const list = unwrapList(body, ['trials', 'matches', 'ranked', 'results', 'hits']);
  return list.map(normalizeTrialMatch).filter(Boolean);
}

/**
 * Derive a 7D [ddr,mapk,pi3k,vegf,her2,io,efflux] array ONLY from a backend patient_vector.
 * Returns null when the backend vector does not expose those axes — never invents heuristics.
 */
export function mechanismVector7dFromPatientVector(pv) {
  if (!pv) return null;
  if (Array.isArray(pv)) {
    if (pv.length >= 7) return pv.slice(0, 7).map((v) => (v == null ? null : Number(v)));
    return null;
  }
  if (typeof pv !== 'object') return null;
  const keys = ['ddr', 'mapk', 'pi3k', 'vegf', 'her2', 'io', 'efflux'];
  if (!keys.some((k) => Object.prototype.hasOwnProperty.call(pv, k))) return null;
  return keys.map((k) => {
    if (!Object.prototype.hasOwnProperty.call(pv, k) || pv[k] == null) return null;
    const n = Number(pv[k]);
    return Number.isFinite(n) ? n : null;
  });
}

function mergeTrialLists(vectorRows, matchRows, topK) {
  const byId = new Map();
  for (const t of vectorRows || []) {
    const id = t.nct_id || t.trial_id;
    if (!id) continue;
    byId.set(String(id), { ...t });
  }
  for (const t of matchRows || []) {
    const id = t.nct_id || t.trial_id;
    if (!id) continue;
    const key = String(id);
    const existing = byId.get(key);
    if (!existing) {
      byId.set(key, { ...t });
      continue;
    }
    byId.set(key, {
      ...existing,
      ...t,
      // Prefer vector-search numeric fields when present
      match_score: existing.match_score ?? t.match_score ?? t.fit_score ?? null,
      base_dot: existing.base_dot ?? t.base_dot ?? null,
      orthogonal_subgate_dot: existing.orthogonal_subgate_dot ?? t.orthogonal_subgate_dot ?? null,
      door_category: existing.door_category ?? t.door_category ?? null,
      // Enrich with match_patient SL / MoA fields
      sl_corroborated:
        typeof t.sl_corroborated === 'boolean'
          ? t.sl_corroborated
          : existing.sl_corroborated,
      fit_score: t.fit_score ?? existing.fit_score ?? null,
      mechanism_rationale: t.mechanism_rationale ?? existing.mechanism_rationale ?? null,
      primary_moa: t.primary_moa ?? existing.primary_moa ?? null,
    });
  }
  return Array.from(byId.values()).slice(0, topK);
}

/**
 * Trial match: POST /api/v1/trials/match_patient with MatchPatientRequest,
 * and/or POST /api/kb/search/vector with patient_8d + candidate_drugs.
 * Returns { source, trials, raw, patient_vector }.
 */
export async function matchTrials({
  patientId,
  chart,
  therapyFitResponse,
  request, // legacy alias for chart-derived therapy-fit request (ignored for wire shape)
  query,
  topK = 10,
} = {}) {
  const sourceChart = chart || request || null;
  const matchReq = buildMatchPatientRequest(sourceChart || {}, { topK });
  if (!matchReq.cancer_type && query) {
    matchReq.cancer_type = normalizeCancerType(query);
  }

  const patient_8d = therapyFitResponse?.patient_8d_vector || null;
  const candidate_drugs = (therapyFitResponse?.ranked_drugs || [])
    .slice(0, 5)
    .map((d) => d?.drug_name || d?.drug || d?.name)
    .filter(Boolean);

  const canMatchPatient = matchReq.mutations.length > 0 || Object.keys(matchReq.biomarkers).length > 0;
  const canVectorSearch = Boolean(patient_8d) || candidate_drugs.length > 0 || Boolean(query) || Boolean(matchReq.cancer_type);

  let matchBody = null;
  let matchErr = null;
  let vectorBody = null;
  let vectorErr = null;

  if (canMatchPatient) {
    try {
      matchBody = await apiPost('/api/v1/trials/match_patient', matchReq);
    } catch (e) {
      matchErr = e;
    }
  }

  const shouldVector =
    canVectorSearch && (Boolean(patient_8d) || candidate_drugs.length > 0 || Boolean(query) || Boolean(matchErr) || !canMatchPatient);

  if (shouldVector) {
    const vectorPayload = {
      query: query || matchReq.cancer_type || 'cancer',
      top_k: topK,
    };
    if (patient_8d) vectorPayload.patient_8d = patient_8d;
    if (candidate_drugs.length) vectorPayload.candidate_drugs = candidate_drugs;
    if (matchReq.cancer_type) vectorPayload.disease = matchReq.cancer_type;
    try {
      vectorBody = await apiPost('/api/kb/search/vector', vectorPayload);
    } catch (e) {
      vectorErr = e;
    }
  }

  const matchTrialsList = matchBody ? unwrapTrials(matchBody) : [];
  const vectorTrialsList = vectorBody ? unwrapTrials(vectorBody) : [];
  const patient_vector = matchBody?.patient_vector || null;

  if (matchBody && vectorBody) {
    return {
      source: 'match_patient+vector-search',
      trials: mergeTrialLists(vectorTrialsList, matchTrialsList, topK),
      raw: { match_patient: matchBody, vector_search: vectorBody },
      patient_vector,
    };
  }
  if (matchBody) {
    return { source: 'match_patient', trials: matchTrialsList, raw: matchBody, patient_vector };
  }
  if (vectorBody) {
    return { source: 'vector-search', trials: vectorTrialsList, raw: vectorBody, patient_vector: null };
  }

  const errMsg = [
    matchErr ? `match_patient: ${matchErr.message}` : null,
    vectorErr ? `vector-search: ${vectorErr.message}` : null,
    !canMatchPatient && !canVectorSearch ? 'No mutations/biomarkers/patient_8d/query available for trial match' : null,
  ]
    .filter(Boolean)
    .join('; ');
  throw new Error(errMsg || 'Trial match failed');
}

/**
 * POST /api/workflow/save with { trial: { nct_id, ... }, status }.
 * Accepts options as `{ column, status }` or a legacy status string.
 */
export async function saveTrialToWorkflow(trial, options = {}) {
  const opts = typeof options === 'string' ? { status: options } : (options || {});
  const status = opts.status || opts.column || 'review_required';
  const nct_id = firstDefined(trial?.nct_id, trial?.trial_id, trial?.nctId, trial?.id);
  const payloadTrial = { ...(trial || {}), nct_id: nct_id || trial?.nct_id };
  return apiPost('/api/workflow/save', { trial: payloadTrial, status });
}

/** Alias used by workbench UI — same roster as fetchPatientRoster(). */
export async function fetchPatients() {
  const { roster, error } = await fetchPatientRoster();
  if (error && (!roster || roster.length === 0)) throw error;
  return roster;
}

/** Persist chart fields via PUT /api/patients/:id. */
export async function updatePatientProfile(patientId, payload) {
  return apiPut(`/api/patients/${encodeURIComponent(patientId)}`, {
    patient_id: patientId,
    ...(payload || {}),
  });
}

/**
 * Live Qdrant Cloud AACR / SL / trials evidence search.
 * Collection rules:
 * - aacr_2026_units → ingest_tier: "ALLOW"
 * - crispro_sl_pathway_units_v1 | crispro_trials_multivec_v2 → ingest_tier: null
 */
export async function searchAacrEvidence(payload = {}) {
  const query = String(payload.query || '').trim();
  if (!query) throw new Error('Evidence search requires a non-empty query.');
  const collection = payload.collection || 'aacr_2026_units';
  const top_k = payload.top_k ?? payload.topK ?? 5;
  let ingest_tier;
  if (
    Object.prototype.hasOwnProperty.call(payload, 'ingest_tier')
    && payload.ingest_tier !== undefined
  ) {
    ingest_tier = payload.ingest_tier;
  } else if (collection === 'aacr_2026_units') {
    ingest_tier = 'ALLOW';
  } else if (
    collection === 'crispro_sl_pathway_units_v1' ||
    collection === 'crispro_trials_multivec_v2'
  ) {
    ingest_tier = null;
  } else {
    ingest_tier = 'ALLOW';
  }
  if (!AACR_RAG_API_MOUNTED) {
    return {
      status: FEATURE_NOT_MOUNTED,
      feature: 'aacr_rag/search',
      query,
      top_k,
      collection,
      ingest_tier,
      results: [],
      ruo: true,
    };
  }
  return apiPost('/api/aacr_rag/search', {
    query,
    top_k,
    collection,
    ingest_tier,
  });
}

/**
 * Backward-compatible evidence search.
 * Options may be a patientId string (legacy) or `{ collection, top_k, patient_id }`.
 * Returns { status: 'live', items, collection, query, ruo: true }.
 */
export async function searchEvidence(query, options = {}) {
  const opts = typeof options === 'string' ? { patient_id: options } : (options || {});
  const body = await searchAacrEvidence({
    query,
    collection: opts.collection || 'aacr_2026_units',
    top_k: opts.top_k ?? opts.topK ?? 5,
    ingest_tier: opts.ingest_tier,
  });
  if (body?.status === FEATURE_NOT_MOUNTED) {
    return {
      status: FEATURE_NOT_MOUNTED,
      feature: body.feature || 'aacr_rag/search',
      items: [],
      results: [],
      collection: body.collection || opts.collection || 'aacr_2026_units',
      query: body.query || query,
      ruo: true,
      raw: body,
    };
  }
  const results = Array.isArray(body?.results) ? body.results : Array.isArray(body) ? body : [];
  return {
    status: 'live',
    items: results,
    results,
    collection: body?.collection || opts.collection || 'aacr_2026_units',
    query: body?.query || query,
    ruo: body?.ruo !== false,
    raw: body,
  };
}

/** POST /api/tumor/ingest_ngs → { tumor_context, provenance } */
export async function ingestTumorNgsReport(reportPayload = {}) {
  const reportJson = reportPayload.report_json || reportPayload;
  const payload = {
    report_json: reportJson,
    report_text: reportPayload.report_text || null,
    platform: reportPayload.platform || reportJson?.platform || 'FoundationOne_CDx',
    report_source:
      reportPayload.report_source ||
      reportPayload.platform ||
      reportJson?.report_source ||
      reportJson?.platform ||
      'FoundationOne_CDx',
  };
  return apiPost('/api/tumor/ingest_ngs', payload);
}

function collectResistanceMutations(chart) {
  const out = [];
  const seen = new Set();
  const push = (m) => {
    if (!m) return;
    if (typeof m === 'string') {
      const gene = m.trim().split(/\s+/)[0];
      if (!gene) return;
      const key = m.trim().toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ gene, hgvs_p: m.trim().slice(gene.length).trim() || undefined });
      return;
    }
    const gene = firstDefined(m.gene, m.hugo_gene_symbol, m.symbol);
    if (!gene) return;
    const hgvs_p = firstDefined(m.hgvs_p, m.protein_change, m.variant, m.hgvs);
    const key = `${gene}|${hgvs_p || ''}`.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      gene,
      hgvs_p: hgvs_p || undefined,
      consequence: firstDefined(m.consequence, m.variant_type, m.classification) || undefined,
    });
  };
  const somatic = chart?.tumor_context?.somatic_mutations || chart?.mutations || [];
  const germline = (chart?.germline_variants || []).filter((v) => {
    const cls = String(firstDefined(v.classification, v.significance, v.clinvar_significance) || '').toLowerCase();
    // Include when classification missing or pathogenic / likely pathogenic.
    return !cls || /pathogenic|likely/.test(cls);
  });
  (Array.isArray(somatic) ? somatic : []).forEach(push);
  (Array.isArray(germline) ? germline : []).forEach(push);
  return out;
}

/** POST /api/resistance/predict */
export async function predictPatientResistance(patientChart) {
  const patient_id = firstDefined(patientChart?.patientId, patientChart?.patient_id, patientChart?.id);
  const disease = firstDefined(
    patientChart?.cancer_type,
    patientChart?.disease?.type,
    patientChart?.disease,
    patientChart?.diagnosis?.primary,
    'unknown',
  );
  const treatment_line = Number(
    firstDefined(
      patientChart?.stage_info?.treatment_line,
      patientChart?.treatment_line,
      1,
    ),
  ) || 1;
  const prior_therapies = [];
  const hist = patientChart?.treatment_history;
  if (Array.isArray(hist)) {
    hist.forEach((t) => {
      const label = firstDefined(t?.drug, t?.regimen, t?.name, typeof t === 'string' ? t : null);
      if (label) prior_therapies.push(String(label));
    });
  }
  return apiPost('/api/resistance/predict', {
    patient_id,
    disease: typeof disease === 'string' ? disease : String(disease),
    mutations: collectResistanceMutations(patientChart),
    current_drug_class: patientChart?.current_drug_class || null,
    current_regimen: patientChart?.current_regimen || null,
    treatment_line,
    prior_therapies,
  });
}

/** POST /api/care/monitoring_plan */
export async function fetchPatientMonitoringPlan(patientChart) {
  const ca125_series = firstDefined(
    patientChart?.therapy_fit_v4_input?.tier3_kinetics?.ca125_series,
    patientChart?.tumor_context?.ca125_history,
    patientChart?.ca125_history,
    patientChart?.biomarkers?.ca125_history,
    [],
  );
  const ca125_value = firstDefined(
    patientChart?.biomarkers?.ca125,
    patientChart?.ca125_value,
    patientChart?.labs?.ca125_value,
    null,
  );
  return apiPost('/api/care/monitoring_plan', {
    ca125_value: ca125_value == null ? null : Number(ca125_value),
    ca125_series: Array.isArray(ca125_series) ? ca125_series : [],
    treatment_ongoing: true,
    histotype: firstDefined(patientChart?.histotype, patientChart?.tumor_context?.histotype, 'HGSOC'),
  });
}

/** Build PATH-A mutation string tokens from chart somatic + germline. */
export function buildPathAMutationTokens(chart) {
  const objs = collectMutationObjects(chart);
  const out = [];
  const seen = new Set();
  for (const m of objs) {
    const tok = m._token || mutationToken(m);
    if (!tok || seen.has(tok)) continue;
    seen.add(tok);
    out.push(tok);
  }
  return out;
}

/** Coerce chart biomarkers to Record<string,string> (no nulls/objects). */
export function buildPathABiomarkers(chart) {
  const req = buildMatchPatientRequest(chart || {}, { topK: 6 });
  return req.biomarkers || {};
}

export {
  deriveDoctor8dVectorFromV4,
  fetchDoctorCaseResolution,
  submitTumorBoardDecision,
  fetchTumorBoardDecisions,
  isAyeshaPatient,
  evaluatePatientRegimenHazard,
  fetchBilinearTrialsMoa,
  fetchPathATrialMatches,
  fetchPatientCa125History,
  recordPatientCa125Draw,
  scoreImmunotherapyArbiter,
  splitRegimenDrugTokens,
  deriveDefaultRegimenDrugNames,
  extractParpFalsified,
  extractContraindicatedBlacklist,
} from './tumorBoardApi';

export { screenPatientPharmacogenes, fetchDosingGuidance } from './patientPgxApi';
