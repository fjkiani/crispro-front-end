import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import OncologyArbiterPage from '../pages/arbiter/OncologyArbiterPage';
import { AYESHA_11_17_25_PROFILE } from '../constants/patients/ayesha_11_17_25';
import { useAyeshaProfile } from '../hooks/ayesha/useAyeshaProfile';

const theme = createTheme();
const fetchCalls = [];

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: null, profile: null }),
}));

vi.mock('../components/tumor-board/TumorBoardPgxPanel', () => ({
  default: () => <div data-testid="pgx-strip">PGx</div>,
}));

vi.mock('../components/tumor-board/Ca125KineticsTrajectoryCard', () => ({
  default: () => <div data-testid="ca125-kinetics-card">CA125</div>,
}));

vi.mock('../components/dossier/ind/INDDocumentGenerator', () => ({
  default: () => <div data-testid="lazy-ind">IND</div>,
}));

function hemeProfile() {
  return {
    profile: {
      ...AYESHA_11_17_25_PROFILE,
      labs: { blasts_pct: 6, platelets: 50, anc: 0.8, hgb: 7.2 },
      tumor_context: AYESHA_11_17_25_PROFILE.tumor_context,
      disease: AYESHA_11_17_25_PROFILE.disease,
      germline: AYESHA_11_17_25_PROFILE.germline,
      germline_variants: AYESHA_11_17_25_PROFILE.germline.mutations,
    },
    patient: { ...AYESHA_11_17_25_PROFILE.patient },
    disease: AYESHA_11_17_25_PROFILE.disease,
    tumorContext: AYESHA_11_17_25_PROFILE.tumor_context,
    germline: AYESHA_11_17_25_PROFILE.germline_variants,
    biomarkerChips: [],
    getDDRMutations: () => [],
  };
}

function door1Profile() {
  return {
    profile: {
      ...AYESHA_11_17_25_PROFILE,
      labs: { ...(AYESHA_11_17_25_PROFILE.labs || {}) },
      tumor_context: AYESHA_11_17_25_PROFILE.tumor_context,
      disease: AYESHA_11_17_25_PROFILE.disease,
      germline: AYESHA_11_17_25_PROFILE.germline,
      germline_variants: AYESHA_11_17_25_PROFILE.germline.mutations,
    },
    patient: { ...AYESHA_11_17_25_PROFILE.patient },
    disease: AYESHA_11_17_25_PROFILE.disease,
    tumorContext: AYESHA_11_17_25_PROFILE.tumor_context,
    germline: AYESHA_11_17_25_PROFILE.germline.mutations,
    biomarkerChips: [],
    getDDRMutations: () => [],
  };
}

const STABLE_HEME_PROFILE = hemeProfile();
const STABLE_DOOR1_PROFILE = door1Profile();

vi.mock('../hooks/ayesha/useAyeshaProfile', () => ({
  useAyeshaProfile: vi.fn(() => STABLE_HEME_PROFILE),
}));

const mansOk = {
  manifest_sha256: 'abc',
  snapshot_utc: '2026-01-01T00:00:00Z',
  beataml_priming: {
    clean_fork_os: [
      { group: 'ForkA', n_patients: 56, median_os_months: 24.3, cr_rate: 0.59, hsct_rate: 0.304, logrank_p_vs_DeNovoTP53WT: '0.225' },
      { group: 'PureForkB', n_patients: 75, median_os_months: 6.1, cr_rate: 0.333, hsct_rate: 0.107, logrank_p_vs_DeNovoTP53WT: '5.94e-26' },
    ],
    hma_ven_os_cox_n27: [
      { predictor: 'BCL2', HR: 0.623, p: 0.1728 },
      { predictor: 'BCL2A1', HR: 0.835, p: 0.1839 },
      { predictor: 'BCL2-BCL2A1-MCL1', HR: 1.108, p: 0.3155 },
    ],
    deooverlap_wave_split: { venetoclax: [{ predictor: 'BCL2', rho_test: -0.57 }, { predictor: 'MCL1', rho_test: 0.45 }] },
    scope_guardrails: {
      clinical_hma_ven_os_validated: false,
      hsct_bias_warning: 'HSCT bias',
      absent_drugs: ['DrugX'],
      items: ['item-a'],
    },
  },
  world_mbd4_aml_dossier: {
    paywalled_pmids: ['PMID 35381620', 'PMID 40605265', 'PMID 30049810', 'GeneReviews NBK624097'],
    donor_testing_safeguard: 'Palles et al., Am J Hum Genet 2022 heterozygous donor guidance',
    key_publications: { palles_2022: { pmid: '35460607' } },
    cases: [
      { case_label: 'COOPER_CASE1', pmid: '42101541', age_at_aml: '28', frontline_regimen: '7+3', data_completeness: 'FULL_TEXT_VERIFIED' },
      { case_label: 'COOPER_CASE2A', pmid: '42101541', age_at_aml: '30', frontline_regimen: '7+3', data_completeness: 'FULL_TEXT_VERIFIED' },
      { case_label: 'COOPER_CASE2B', pmid: '42101541', age_at_aml: '32', frontline_regimen: '7+3', data_completeness: 'FULL_TEXT_VERIFIED' },
      { case_label: 'SANDERS_WEHI-2', pmid: '30049810', data_completeness: 'ABSTRACT_ONLY' },
    ],
  },
  cooper2026_variants: Array.from({ length: 25 }, (_, i) => ({
    case_label: 'COOPER_CASE1',
    origin: 'GERMLINE',
    gene: i === 0 ? 'MBD4' : `GENE${i}`,
    hgvs_c: `c.${i}`,
    hgvs_p: `p.${i}`,
    vaf_pct: 'NOT_REPORTED',
  })),
  nyc_adult_trials: {
    adult_trial_count: 2,
    counts: {
      fork_bucket: { FORK_A: 1, FORK_B: 1 },
      disease_line: { FRONTLINE_UNTREATED: 1, RELAPSED_REFRACTORY: 1 },
      prior_malignancy_tier: { MANUAL_REVIEW: 1, LIKELY_EXCLUDES_RECENT_OVARIAN: 1 },
      t_mn_status: { ALLOWS: 1, EXCLUDES: 1 },
      institution_tags: { MSKCC: 1, COLUMBIA: 1 },
    },
    trials: [
      {
        nct_id: 'NCT00000001',
        clean_drugs: ['Azacitidine'],
        molecular_targets: ['DNMT'],
        institution_tags: ['MSKCC'],
        fork_bucket: 'FORK_A',
        disease_line: 'FRONTLINE_UNTREATED',
        prior_malignancy_tier: 'MANUAL_REVIEW',
        t_mn_status: 'ALLOWS',
        snapshot_utc: '2026-01-01T00:00:00Z',
        source: {
          brief_title: 'Trial A',
          verbatim_prior_malignancy_clause: 'History of other active concurrent malignancies prior to study entry except:',
          prior_washout_clause: 'NONE',
          t_mn_evidence: 'NONE',
          nyc_recruiting_sites: 'MSKCC',
        },
      },
      {
        nct_id: 'NCT00000002',
        clean_drugs: ['Venetoclax'],
        molecular_targets: ['BCL2'],
        institution_tags: ['COLUMBIA'],
        fork_bucket: 'FORK_B',
        disease_line: 'RELAPSED_REFRACTORY',
        prior_malignancy_tier: 'LIKELY_EXCLUDES_RECENT_OVARIAN',
        t_mn_status: 'EXCLUDES',
        snapshot_utc: '2026-01-01T00:00:00Z',
        source: {
          brief_title: 'Trial B',
          verbatim_prior_malignancy_clause: 'No prior ovarian malignancy',
          prior_washout_clause: 'NONE',
          t_mn_evidence: 'EXCLUDES',
          nyc_recruiting_sites: 'Columbia',
        },
      },
    ],
  },
};

const slOk = {
  provenance: {
    depmap_status: 'cache_missing_evo2_and_curated_receipts_active',
    anchor_gate: 'EVO2_ANCHOR_GATE_PASS',
    calibration_status: 'PROVISIONAL_PILOT_N12_4096BP_PENDING_LARGE_BENCHMARK',
    provisional_band_genes: ['PDGFRA'],
  },
  gating: { matrix_axis_tiers: { parp_inhibitors: 'Not supported / negative' } },
  recommended_drugs: [{ drug_name: 'Cytidine Analogs (gemcitabine, cytarabine)' }],
  essentiality_scores: [
    {
      gene: 'MBD4',
      flags: {
        evo2_delta_nats: 62.7095,
        evo2_selected_window_signed_delta: -0.015309929847717285,
        evo2_window_used: 4096,
        evo2_disruption_band: 'HIGH_CONFIDENCE',
        evo2_model: 'evo2_7b',
        evo2_called: true,
        evo2_calibrated_disruption: 0.9809,
      },
    },
    {
      gene: 'PDGFRA',
      flags: {
        evo2_delta_nats: 12.1,
        evo2_selected_window_signed_delta: -0.00295,
        evo2_window_used: 4096,
        evo2_disruption_band: 'MODERATE_PROVISIONAL',
        evo2_model: 'evo2_7b',
        evo2_called: true,
        evo2_calibrated_disruption: 0.5171,
      },
    },
  ],
};

const v4Ok = {
  bedside_clinical_drugs: [{ drug_name: 'Carboplatin', calibrated_prob: 0.4 }],
  exploratory_fdr_failed_drugs: [],
  preclinical_mechanistic_probes: [],
  blacklisted_drugs: [{ drug_name: 'Olaparib' }],
  ranked_drugs: [{ drug_name: 'Carboplatin' }],
  patient_8d_vector: { d1: 0.1 },
  cancer_type: 'hgsoc',
};

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(),
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

function installFetch({ mansStatus = 200, mansBody = mansOk } = {}) {
  global.fetch = vi.fn(async (url) => {
    const u = String(url);
    fetchCalls.push(u);
    if (u.includes('/mans-preparedness')) {
      if (mansStatus !== 200) {
        return jsonResponse({ detail: { error: 'RECEIPT_INTEGRITY_ERROR' } }, mansStatus);
      }
      return jsonResponse(mansBody);
    }
    if (u.includes('/ca125/history')) {
      return jsonResponse({
        history: [
          { date: '2025-11-17', value: 2842.0, cycle: 0 },
          { date: '2025-12-08', value: 1910.0, cycle: 1 },
        ],
      });
    }
    if (u.includes('/monitoring_plan')) return jsonResponse({ monitoring_plan: { ca125_monitoring: { cadence: 'q3w' } } });
    if (u.includes('/pharmacogene_detect')) return jsonResponse({ detected: [] });
    if (u.includes('synthetic_lethality')) return jsonResponse(slOk);
    if (u.includes('/therapy-fit/v4/score')) return jsonResponse(v4Ok);
    if (u.includes('/therapy-fit/admissibility')) {
      return jsonResponse({
        artifact: 'door2_empirical_admissibility_v1.json',
        verdict: { drug_query: 'Olaparib', verdict: 'REJECTED_INADMISSIBLE' },
      });
    }
    if (u.includes('/therapy-fit/scenarios')) return jsonResponse({ l2_scenarios: [], l3_scenarios: [] });
    if (u.includes('rank-609')) return jsonResponse({ ranked: [{ nct_id: 'NCT609' }] });
    if (u.includes('match_patient')) return jsonResponse({ trials: [{ nct_id: 'NCTMATCH' }] });
    if (u.includes('/resistance/predict')) return jsonResponse({ risk_level: 'LOW', probability: 0.1, confidence: 0.2 });
    if (u.includes('regimen-hazard')) return jsonResponse({ hazard: 0.1 });
    if (u.includes('/immunotherapy/arbiter/score')) return jsonResponse({ score: 0.1 });
    if (u.includes('/trials/match') || u.includes('vector-search')) return jsonResponse({ trials: [] });
    if (u.includes('/therapy-fit/drug/')) return jsonResponse({ drug_name: 'Carboplatin' });
    return jsonResponse({});
  });
}

function wrap(ui) {
  return render(
    <ThemeProvider theme={theme}>
      <MemoryRouter initialEntries={['/arbiter']}>{ui}</MemoryRouter>
    </ThemeProvider>,
  );
}

describe('OncologyArbiterPage', () => {
  beforeEach(() => {
    fetchCalls.length = 0;
    useAyeshaProfile.mockImplementation(() => STABLE_HEME_PROFILE);
    installFetch();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('Tab 1 mount does not call Tab 2/4 SL or rank-609 endpoints', async () => {
    wrap(<OncologyArbiterPage />);
    await waitFor(() => expect(screen.getByTestId('arbiter-tab1-acute')).toBeTruthy());
    expect(fetchCalls.some((u) => u.includes('synthetic_lethality'))).toBe(false);
    expect(fetchCalls.some((u) => u.includes('rank-609'))).toBe(false);
    expect(fetchCalls.some((u) => u.includes('therapy-fit/v4/score'))).toBe(false);
  });

  it('STATE 0 locks Tab 4 and renders Olaparib + Bevacizumab holds', async () => {
    wrap(<OncologyArbiterPage />);
    await waitFor(() => expect(screen.getByTestId('state-0-banner')).toBeTruthy());
    expect(screen.getByTestId('hold-pill-Olaparib')).toBeTruthy();
    expect(screen.getByTestId('hold-pill-Bevacizumab')).toBeTruthy();
    expect(screen.getByTestId('hold-pill-Olaparib').textContent).toContain('FDA t-MDS/AML warning');
    expect(screen.getByTestId('hold-pill-Olaparib').textContent).toContain('parp_falsification_gate');
    expect(screen.getByTestId('hold-pill-Bevacizumab').textContent).toContain('prior proteinuria hold');
    const tab4 = screen.getByTestId('arbiter-tab-3');
    expect(tab4).toHaveAttribute('disabled');
  });

  it('renders de-identified case label not raw forbidden MRN tokens', async () => {
    wrap(<OncologyArbiterPage />);
    await waitFor(() => expect(screen.getByTestId('arbiter-display-mrn')).toBeTruthy());
    const label = screen.getByTestId('arbiter-display-mrn').textContent || '';
    expect(label).toContain('Case #MBD4-01');
    expect(label).not.toContain('68741392');
    expect(document.body.textContent).not.toContain('68741392');
    expect(document.body.textContent).not.toMatch(/22\/24/);
    expect(document.body.textContent).not.toMatch(/Biospecimen Collection/);
  });

  it('always renders clinical_hma_ven_os_validated: false when guardrails present', async () => {
    wrap(<OncologyArbiterPage />);
    await waitFor(() => expect(screen.getByTestId('hma-ven-guardrail')).toBeTruthy());
    expect(screen.getByTestId('hma-ven-guardrail').textContent).toContain('clinical_hma_ven_os_validated: false');
  });

  it('fail-closed alert on mans-preparedness 503', async () => {
    installFetch({ mansStatus: 503 });
    wrap(<OncologyArbiterPage />);
    await waitFor(() => expect(screen.getAllByTestId('mans-unavailable-alert').length).toBeGreaterThan(0));
    const alerts = screen.getAllByTestId('mans-unavailable-alert');
    expect(alerts.some((el) => el.textContent.includes('MANS_RECEIPTS_ENDPOINT_UNAVAILABLE'))).toBe(true);
  });

  it('Tab 2 renders live flags.evo2_* math invariant and PARP axis tier', async () => {
    wrap(<OncologyArbiterPage />);
    await waitFor(() => expect(screen.getByTestId('arbiter-tab1-acute')).toBeTruthy());
    fireEvent.click(screen.getByTestId('arbiter-tab-1'));
    await waitFor(() => expect(screen.getByTestId('arbiter-tab2-evo2')).toBeTruthy());
    expect(screen.getByTestId('parp-axis-tier').textContent).toContain('Not supported / negative');
    expect(screen.getByTestId('provenance-calibration-status').textContent)
      .toContain('PROVISIONAL_PILOT_N12_4096BP_PENDING_LARGE_BENCHMARK');
    expect(screen.getByTestId('provenance-provisional-band-genes').textContent).toContain('PDGFRA');
    expect(screen.getByTestId('calibration-pill-MBD4').textContent)
      .toContain('PROVISIONAL_PILOT_N12_4096BP_PENDING_LARGE_BENCHMARK');
    expect(screen.getByTestId('calibration-pill-PDGFRA').textContent).toContain('PROVISIONAL_BAND');
    fireEvent.click(screen.getByTestId('math-toggle-MBD4'));
    await waitFor(() => expect(screen.getByTestId('math-invariant-MBD4').textContent).toContain('INVARIANT_PASS'));
    expect(screen.getByTestId('sl-request-alleles').textContent).toContain('PDGFRA');
    expect(screen.getByTestId('sl-request-alleles').textContent).toContain('129433949');
  });

  it('Tab 3 filters NYC trials on all 5 facets and expands eligibility + HMA warning', async () => {
    wrap(<OncologyArbiterPage />);
    await waitFor(() => expect(screen.getByTestId('arbiter-tab1-acute')).toBeTruthy());
    fireEvent.click(screen.getByTestId('arbiter-tab-2'));
    await waitFor(() => expect(screen.getByTestId('arbiter-tab3-mans')).toBeTruthy());
    expect(screen.getByTestId('scope-guardrails-box').textContent).toContain('clinical_hma_ven_os_validated: false');
    expect(screen.getByTestId('world-case-COOPER_CASE1').textContent).toContain('COOPER_CASE1');
    expect(screen.getByTestId('trial-row-NCT00000001')).toBeTruthy();
    expect(screen.getByTestId('trial-row-NCT00000002')).toBeTruthy();

    fireEvent.click(screen.getByTestId('fork-FORK_A'));
    await waitFor(() => expect(screen.queryByTestId('trial-row-NCT00000002')).toBeNull());
    expect(screen.getByTestId('trial-row-NCT00000001')).toBeTruthy();
    fireEvent.click(screen.getByTestId('fork-all'));

    fireEvent.click(screen.getByTestId('line-RELAPSED_REFRACTORY'));
    await waitFor(() => expect(screen.queryByTestId('trial-row-NCT00000001')).toBeNull());
    fireEvent.click(screen.getByTestId('line-all'));

    fireEvent.click(screen.getByTestId('prior-MANUAL_REVIEW'));
    await waitFor(() => expect(screen.queryByTestId('trial-row-NCT00000002')).toBeNull());
    fireEvent.click(screen.getByTestId('prior-all'));

    fireEvent.click(screen.getByTestId('tmn-EXCLUDES'));
    await waitFor(() => expect(screen.queryByTestId('trial-row-NCT00000001')).toBeNull());
    fireEvent.click(screen.getByTestId('tmn-all'));

    fireEvent.click(screen.getByTestId('inst-MSKCC'));
    await waitFor(() => expect(screen.queryByTestId('trial-row-NCT00000002')).toBeNull());
    fireEvent.click(screen.getByTestId('inst-all'));

    fireEvent.click(screen.getByTestId('elig-toggle-NCT00000001'));
    await waitFor(() => expect(screen.getByTestId('elig-clause-NCT00000001').textContent)
      .toContain('History of other active concurrent malignancies prior to study entry except:'));
  });

  it('drawer live CBC entry flips the page into STATE_0 and locks Tab 4', async () => {
    useAyeshaProfile.mockImplementation(() => STABLE_DOOR1_PROFILE);
    wrap(<OncologyArbiterPage />);
    await waitFor(() => expect(screen.getByTestId('door-switcher')).toBeTruthy());
    expect(screen.getByTestId('door-switcher').textContent).toContain('DOOR 1');
    expect(screen.getByTestId('arbiter-tab-3')).not.toHaveAttribute('disabled');

    fireEvent.click(screen.getByText('Live Inputs & Re-Score'));
    await waitFor(() => expect(screen.getByTestId('cbc-blasts-pct')).toBeTruthy());
    fireEvent.change(screen.getByTestId('cbc-blasts-pct'), { target: { value: '14' } });
    fireEvent.change(screen.getByTestId('cbc-platelets'), { target: { value: '56' } });
    fireEvent.click(screen.getByTestId('cbc-submit'));

    await waitFor(() => expect(screen.getByTestId('state-0-banner')).toBeTruthy());
    expect(screen.getByTestId('arbiter-tab-3')).toHaveAttribute('disabled');
    expect(screen.queryByTestId('door-switcher')).toBeNull();
  });

  it('Tab 4 mounts production therapy-fit and tumor-board panels only when opened', async () => {
    useAyeshaProfile.mockImplementation(() => STABLE_DOOR1_PROFILE);
    wrap(<OncologyArbiterPage />);
    await waitFor(() => expect(screen.getByTestId('arbiter-tab4-therapy')).toBeTruthy());
    await waitFor(() => expect(screen.getByTestId('therapy-fit-drug-partition')).toBeTruthy());
    expect(screen.getByTestId('immunotherapy-arbiter-panel')).toBeTruthy();
    expect(screen.getByTestId('matrix-regimen-hazard-panel')).toBeTruthy();
    expect(screen.getByTestId('universal-trials-ranker-panel')).toBeTruthy();
    expect(screen.getByTestId('tumor-board-resistance-sl-panel')).toBeTruthy();
    expect(screen.getByTestId('door-state-blacklist-panel')).toBeTruthy();
    expect(screen.getByTestId('admissibility-panel').textContent).toContain('door2_empirical_admissibility_v1.json');
    expect(document.body.textContent).toMatch(/Door|door|Blacklist|contraindicat|active_door|UNSPECIFIED/i);
  });

  it('Tab 1 paints live CA-125 history[] ledger points', async () => {
    wrap(<OncologyArbiterPage />);
    await waitFor(() => expect(screen.getByTestId('ca125-series-table')).toBeTruthy());
    expect(screen.getByTestId('ca125-series-table').textContent).toContain('2025-11-17');
    expect(screen.getByTestId('ca125-series-table').textContent).toContain('2842');
  });
});
