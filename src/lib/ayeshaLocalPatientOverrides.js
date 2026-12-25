/**
 * Canonical localStorage keys + therapy-fit POST body overlays (CA-125 / HRD / RSS).
 * Shared by Phase 3 bundle, Phase 6 tumor board, and DataEntryPanel.
 */

export const CA125_KEY = 'ayesha_ca125_history_v1';
export const HRD_KEY = 'ayesha_hrd_v1';
export const RSS_KEY = 'ayesha_rss_inputs_v1';

export function loadCA125History() {
  try {
    const raw = localStorage.getItem(CA125_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveCA125History(history) {
  const sorted = [...history].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  localStorage.setItem(CA125_KEY, JSON.stringify(sorted));
  localStorage.setItem('ayesha_biomarker_updated_at', String(Date.now()));
}

export function loadHRD() {
  try {
    return JSON.parse(localStorage.getItem(HRD_KEY) || 'null');
  } catch {
    return null;
  }
}

export function saveHRD(entry) {
  localStorage.setItem(HRD_KEY, JSON.stringify(entry));
  localStorage.setItem('ayesha_biomarker_updated_at', String(Date.now()));
}

export function loadRSSInputs() {
  try {
    return JSON.parse(localStorage.getItem(RSS_KEY) || 'null');
  } catch {
    return null;
  }
}

/**
 * Build optional POST body fields for /api/ayesha/therapy-fit/bundle.
 * @returns {{ body: object, localSources: string[] }}
 */
export function buildTherapyFitLocalRequestBody() {
  const ca125History = loadCA125History();
  const hrdEntry = loadHRD();
  const body = {};
  const localSources = [];

  if (ca125History.length > 0) {
    body.ca125_history = ca125History;
    const last = ca125History[ca125History.length - 1];
    if (last?.value != null) {
      body.ca125_value = last.value;
      body.ca125_date = last.date;
    }
    localSources.push('ca125_history');
  }
  if (hrdEntry?.hrd_score != null) {
    body.hrd_score = hrdEntry.hrd_score;
    body.hrd_status = hrdEntry.hrd_status;
    localSources.push('hrd');
  }

  const rssInputs = loadRSSInputs();
  if (rssInputs && Object.keys(rssInputs).length > 0) {
    body.rss_inputs = rssInputs;
    localSources.push('rss');
  }

  if (localSources.length > 0) {
    body._local_data_sources = localSources;
  }

  return { body, localSources };
}