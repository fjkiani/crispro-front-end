/** Extract clinical gate fields from therapy-fit bundle responses. */

export function pickParpGate(therapyBundle) {
  if (!therapyBundle || typeof therapyBundle !== 'object') return null;
  return therapyBundle.parp_falsification_gate
    || therapyBundle?.levels?.L1?.parp_falsification_gate
    || therapyBundle?.levels?.l1?.parp_falsification_gate
    || null;
}

export function pickBlacklist(therapyBundle) {
  if (!therapyBundle || typeof therapyBundle !== 'object') return [];
  return therapyBundle.blacklisted_drugs
    || therapyBundle?.levels?.L1?.blacklisted_drugs
    || therapyBundle?.levels?.l1?.blacklisted_drugs
    || [];
}