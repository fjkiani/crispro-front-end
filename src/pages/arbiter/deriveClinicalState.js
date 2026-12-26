const num = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export const DEIDENTIFIED_CASE_LABEL = 'Case #MBD4-01';

export function resolveDisplayMrn(chart, emrSession) {
  const fromEmr = emrSession?.mrn || emrSession?.patient_mrn;
  if (fromEmr && String(fromEmr).trim()) return String(fromEmr).trim();
  return DEIDENTIFIED_CASE_LABEL;
}

/**
 * STATE 0: Acute heme lock when any trigger fires (fail-closed labs → no lock).
 */
export function deriveClinicalState(chart) {
  const labs = chart?.labs || chart?.hematology || chart?.cbc || {};
  const blastsPct = num(labs.blasts_pct ?? labs.blasts_percent ?? labs.blasts);
  const anc = num(labs.anc ?? labs.absolute_neutrophil_count);
  const platelets = num(labs.platelets ?? labs.plt);
  const hgb = num(labs.hgb ?? labs.hemoglobin);

  const acuteTriggers = [];
  if (blastsPct !== null && blastsPct >= 5) acuteTriggers.push(`blasts_pct=${blastsPct}`);
  if (anc !== null && anc < 1.0) acuteTriggers.push(`anc=${anc}`);
  if (platelets !== null && platelets < 75) acuteTriggers.push(`platelets=${platelets}`);
  if (hgb !== null && hgb < 8.0) acuteTriggers.push(`hgb=${hgb}`);

  if (acuteTriggers.length > 0) {
    return {
      mode: 'STATE_0',
      defaultTab: 0,
      tab4Locked: true,
      acuteTriggers,
      door: null,
      labs: { blastsPct, anc, platelets, hgb },
    };
  }

  const door = inferDoor(chart);
  return {
    mode: 'DOOR_ACTIVE',
    defaultTab: 3,
    tab4Locked: false,
    acuteTriggers: [],
    door,
    labs: { blastsPct, anc, platelets, hgb },
  };
}

function inferDoor(chart) {
  const line = num(chart?.treatment_line) ?? 1;
  const platinumResistant =
    chart?.platinum_resistant === true
    || String(chart?.platinum_status || '').toLowerCase().includes('resistant');
  if (platinumResistant || line >= 2) return 'DOOR_2';
  return 'DOOR_1';
}

export function acuteHoldPills(chart, clinicalState) {
  const pills = [];
  const plt = clinicalState?.labs?.platelets;
  pills.push({
    drug: 'Olaparib',
    reasons: ['FDA t-MDS/AML warning', 'parp_falsification_gate'],
  });
  pills.push({
    drug: 'Bevacizumab',
    reasons: [
      plt !== null && plt < 75 ? 'Plt < 75 bleeding risk' : 'Plt threshold not met — proteinuria hold still applies',
      'proteinuria clinical hold',
    ],
  });
  if (chart?.tumor_context?.clinical_holds?.proteinuria) {
    pills[1].reasons = ['proteinuria clinical hold', 'organ-toxicity gate'];
  }
  return pills;
}