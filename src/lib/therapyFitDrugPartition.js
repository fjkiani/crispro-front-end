/**
 * Resolve Therapy Fit v4 drug lists from partitioned backend fields.
 * Falls back to ranked_drugs only when partition keys are absent (legacy payloads).
 */

function asDrugList(v) {
  return Array.isArray(v) ? v : [];
}

function hasPartitionKeys(response) {
  if (!response || typeof response !== 'object') return false;
  return (
    Object.prototype.hasOwnProperty.call(response, 'bedside_clinical_drugs')
    || Object.prototype.hasOwnProperty.call(response, 'preclinical_mechanistic_probes')
    || Object.prototype.hasOwnProperty.call(response, 'exploratory_fdr_failed_drugs')
    || Object.prototype.hasOwnProperty.call(response, 'exploratory_drugs')
    || Object.prototype.hasOwnProperty.call(response, 'preclinical_drugs')
  );
}

export function resolveTherapyFitDrugPartition(response) {
  if (!response || typeof response !== 'object') {
    return {
      mode: 'empty',
      bedside: [],
      exploratory: [],
      preclinical: [],
      blacklisted: [],
    };
  }

  const blacklisted = asDrugList(response.blacklisted_drugs);

  if (!hasPartitionKeys(response)) {
    return {
      mode: 'UNPARTITIONED_FALLBACK',
      bedside: asDrugList(response.ranked_drugs),
      exploratory: [],
      preclinical: [],
      blacklisted,
    };
  }

  const exploratory = asDrugList(response.exploratory_fdr_failed_drugs).length
    ? asDrugList(response.exploratory_fdr_failed_drugs)
    : asDrugList(response.exploratory_drugs);

  const preclinical = asDrugList(response.preclinical_mechanistic_probes).length
    ? asDrugList(response.preclinical_mechanistic_probes)
    : asDrugList(response.preclinical_drugs);

  return {
    mode: 'partitioned',
    bedside: asDrugList(response.bedside_clinical_drugs),
    exploratory,
    preclinical,
    blacklisted,
  };
}

export function topDrugNamesFromPartition(partition, limit = 5) {
  const p = partition || {};
  const primary = p.bedside?.length ? p.bedside : asDrugList(p.exploratory).concat(asDrugList(p.preclinical));
  return primary.slice(0, limit).map((d) => d?.drug_name || d?.name || d?.drug).filter(Boolean);
}