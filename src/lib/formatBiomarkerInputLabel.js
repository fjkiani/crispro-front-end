const LABEL_MAP = {
  FOLR1_THRESHOLD_PERCENT_FOR_ELAHERE: 'FOLR1 threshold (ELAHERE eligibility)',
  FOLR1_THRESHOLD_PERCENT: 'FOLR1 threshold',
  FOLR1: 'FOLR1 IHC',
  PD_L1_ASSAY: 'PD-L1 assay',
  PD_L1_CPS: 'PD-L1 CPS',
  PD_L1_STATUS: 'PD-L1 status',
  MMR_STATUS: 'MMR status',
  HRD_SCORE: 'HRD score',
  TMB: 'Tumor mutational burden',
  TMB_SCORE: 'Tumor mutational burden',
  STAGE: 'Disease stage',
  HISTOLOGY: 'Histology',
};

export function formatBiomarkerInputLabel(rawKey) {
  if (rawKey == null) return '';
  const key = String(rawKey).trim();
  if (!key) return '';
  if (LABEL_MAP[key]) return LABEL_MAP[key];
  if (LABEL_MAP[key.toUpperCase()]) return LABEL_MAP[key.toUpperCase()];
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/Percent/g, '%');
}

export function formatBiomarkerInputLabels(inputs) {
  if (!inputs) return [];
  const list = Array.isArray(inputs) ? inputs : Object.keys(inputs || {});
  return list.map((item) => {
    if (typeof item === 'string') return formatBiomarkerInputLabel(item);
    if (item && typeof item === 'object' && item.label) return String(item.label);
    return formatBiomarkerInputLabel(item);
  }).filter(Boolean);
}