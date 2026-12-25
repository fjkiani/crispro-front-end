/**
 * PGx screening & dosing guidance API helpers (extracted from patientApi monolith).
 */
import { apiPost } from './patientApi';

function firstDefined(...vals) {
  for (const v of vals) {
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return null;
}

const DEFAULT_PGX_DRUGS = ['5-fluorouracil', 'capecitabine', 'irinotecan', 'carboplatin', 'olaparib'];

/** POST /api/care/pharmacogene_detect */
export async function screenPatientPharmacogenes(patientChart, candidateDrugs = []) {
  const germline_variants = (patientChart?.germline_variants || [])
    .map((v) => ({
      gene: firstDefined(v.gene, v.hugo_gene_symbol),
      variant: firstDefined(v.variant, v.hgvs_p, v.hgvs_c, v.protein_change, '') || '',
    }))
    .filter((v) => v.gene);
  const drugs = [];
  const seen = new Set();
  [...(candidateDrugs || []), ...DEFAULT_PGX_DRUGS].forEach((d) => {
    const name = String(d || '').trim();
    if (!name) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    drugs.push(name);
  });
  return apiPost('/api/care/pharmacogene_detect', { germline_variants, drugs });
}

/** POST /api/dosing/guidance */
export async function fetchDosingGuidance({
  gene,
  variant,
  drug,
  treatment_line = 1,
  prior_therapies = [],
} = {}) {
  return apiPost('/api/dosing/guidance', {
    gene,
    variant,
    drug,
    treatment_line: treatment_line || 1,
    prior_therapies: prior_therapies || [],
  });
}