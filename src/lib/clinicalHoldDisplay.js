/**
 * Clinical hold helpers — UI display only (does not weaken backend gates).
 */

function drugNamesFromBlacklist(blacklistedDrugs = []) {
  return blacklistedDrugs.map((d) => {
    if (typeof d === 'string') return d.toLowerCase();
    return String(d.drug || d.drug_name || d.name || '').toLowerCase();
  }).filter(Boolean);
}

export function detectBevacizumabClinicalHold({
  blacklistedDrugs = [],
  profile = null,
  extraText = '',
} = {}) {
  const names = drugNamesFromBlacklist(blacklistedDrugs);
  if (names.some((n) => n.includes('bevacizumab') || n.includes('avastin'))) {
    return {
      held: true,
      reason: 'Therapy-fit panel: Bevacizumab contraindicated / blacklisted',
    };
  }

  const history = profile?.patient?.treatment_history || profile?.treatment_history || [];
  for (const row of history) {
    const blob = `${row?.regimen_details || ''} ${row?.drug || ''} ${row?.outcome || ''}`.toLowerCase();
    if (blob.includes('bevacizumab held') || blob.includes('avastin held') || (blob.includes('proteinuria') && blob.includes('bevacizumab'))) {
      return {
        held: true,
        reason: row.regimen_details || 'Bevacizumab held due to proteinuria',
      };
    }
  }

  const chartBlob = String(extraText || '').toLowerCase();
  if (chartBlob.includes('bevacizumab held') || (chartBlob.includes('proteinuria') && chartBlob.includes('bevacizumab'))) {
    return {
      held: true,
      reason: 'Chart documents Bevacizumab hold (proteinuria)',
    };
  }

  return { held: false, reason: null };
}

function normalizeDrugSlug(slug) {
  return (slug || '').toLowerCase().replace(/-/g, ' ').trim();
}

export function isParpDrugSlug(slug) {
  return /olaparib|niraparib|rucaparib|talazoparib|veliparib|parp/i.test(normalizeDrugSlug(slug));
}

export function isBevacDrugSlug(slug) {
  return /bevacizumab|avastin/i.test(normalizeDrugSlug(slug));
}

function isDrugBlacklisted(slug, blacklistedDrugs = []) {
  const name = normalizeDrugSlug(slug).replace(/\s+/g, '');
  const names = drugNamesFromBlacklist(blacklistedDrugs);
  return names.some((n) => {
    const norm = n.replace(/\s+/g, '');
    return name.includes(norm) || norm.includes(name);
  });
}

/**
 * Cold-refresh drug detail gate — URL slug only, no location.state.
 */
export function getDrugDetailClinicalGate({
  slug,
  blacklistedDrugs = [],
  parpGate = null,
  tumorContext = null,
  profile = null,
} = {}) {
  if (isBevacDrugSlug(slug)) {
    const hold = detectBevacizumabClinicalHold({ blacklistedDrugs, profile });
    if (hold.held) {
      return {
        severity: 'error',
        title: 'HELD — BEVACIZUMAB CONTRAINDICATION',
        reason: hold.reason,
        suppressPositive: true,
      };
    }
  }

  if (isParpDrugSlug(slug)) {
    const parp = isParpTherapyBlocked({ parpGate, tumorContext, ddrStatus: null });
    if (parp.blocked) {
      return {
        severity: 'error',
        title: 'PARP THERAPY BLOCKED',
        reason: parp.reason,
        suppressPositive: true,
      };
    }
  }

  if (isDrugBlacklisted(slug, blacklistedDrugs)) {
    return {
      severity: 'warning',
      title: 'THERAPY-FIT BLACKLIST',
      reason: 'This agent is excluded from bedside/clinical panels for this patient.',
      suppressPositive: true,
    };
  }

  return null;
}

export function isParpTherapyBlocked({ parpGate, tumorContext, ddrStatus } = {}) {
  const gate = parpGate && typeof parpGate === 'object' ? parpGate : null;
  if (gate?.falsified === true) return { blocked: true, reason: gate.reason || gate.message || 'PARP genotype falsification gate' };
  if (String(parpGate) === 'GENOTYPE_FALSIFIED') return { blocked: true, reason: 'PARP genotype falsification gate (GENOTYPE_FALSIFIED)' };

  const tc = tumorContext || {};
  const hrd = tc.hrd_score ?? tc.hrd ?? null;
  const hrdNum = typeof hrd === 'number' ? hrd : Number(hrd);
  const s3Threshold = typeof gate?.s3_threshold === 'number' ? gate.s3_threshold : 0.075;
  const patientS3 = gate?.patient_s3_score ?? tc.dna_s3_score ?? tc.s3_score ?? null;
  const s3Num = typeof patientS3 === 'number' ? patientS3 : Number(patientS3);
  const germlineBrca = (tc.germline_status === 'positive' || tc.brca_status === 'MUTANT')
    || (Array.isArray(tc.germline_variants) && tc.germline_variants.some((v) => /BRCA/i.test(v?.gene || '')));

  if (!germlineBrca) {
    const hrdOk = Number.isFinite(hrdNum) && hrdNum >= 42;
    const s3Ok = Number.isFinite(s3Num) && s3Num > s3Threshold;
    if (!hrdOk && !s3Ok) {
      const hrdPart = Number.isFinite(hrdNum) ? `HRD ${hrdNum} < 42` : 'HRD missing';
      const s3Part = Number.isFinite(s3Num) ? `DNA S3 ${s3Num} ≤ ${s3Threshold}` : `DNA S3 missing (need > ${s3Threshold})`;
      return { blocked: true, reason: `BRCA-WT without rescue biomarker (${hrdPart}; ${s3Part})` };
    }
  }

  if (ddrStatus?.DDR_bin_status === 'DDR_proficient' && !germlineBrca) {
    return { blocked: false, caution: true, reason: 'DDR proficient — PARP benefit uncertain' };
  }

  return { blocked: false, reason: null };
}