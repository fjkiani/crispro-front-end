import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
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

function baseProfile() {
  return {
    profile: {
      ...AYESHA_11_17_25_PROFILE,
      labs: { blasts_pct: 6, platelets: 50, anc: 0.8, hgb: 7.2 },
      tumor_context: AYESHA_11_17_25_PROFILE.tumor_context,
      disease: AYESHA_11_17_25_PROFILE.disease,
      germline_variants: AYESHA_11_17_25_PROFILE.germline_variants,
    },
    patient: { ...AYESHA_11_17_25_PROFILE.patient },
    disease: AYESHA_11_17_25_PROFILE.disease,
    tumorContext: AYESHA_11_17_25_PROFILE.tumor_context,
    germline: AYESHA_11_17_25_PROFILE.germline_variants,
    biomarkerChips: [],
    getDDRMutations: () => [],
  };
}

vi.mock('../hooks/ayesha/useAyeshaProfile', () => ({
  useAyeshaProfile: vi.fn(() => baseProfile()),
}));

const mansOk = {
  manifest_sha256: 'abc',
  snapshot_utc: '2026-01-01T00:00:00Z',
  beataml_priming: {
    scope_guardrails: {
      clinical_hma_ven_os_validated: false,
      hsct_bias_warning: 'HSCT bias',
      absent_drugs: ['DrugX'],
      items: [],
    },
  },
  world_mbd4_aml_dossier: {
    paywalled_pmids: ['1', '2', '3', '4'],
    cases: [{ case_id: 'C1', data_completeness: 'partial' }],
  },
  nyc_adult_trials: {
    adult_trial_count: 1,
    counts: { fork_bucket: { A: 1 }, disease_line: { L1: 1 } },
    trials: [{
      nct_id: 'NCT00000001',
      clean_drugs: ['Azacitidine'],
      molecular_targets: ['DNMT'],
    }],
  },
};

function installFetch({ mansStatus = 200, mansBody = mansOk } = {}) {
  global.fetch = vi.fn(async (url, init = {}) => {
    const u = String(url);
    fetchCalls.push(u);
    const jsonResponse = (body, status = 200) => ({
      ok: status >= 200 && status < 300,
      status,
      headers: new Headers(),
      json: async () => body,
      text: async () => JSON.stringify(body),
    });
    if (u.includes('/mans-preparedness')) {
      if (mansStatus !== 200) {
        return jsonResponse({ detail: { error: 'RECEIPT_INTEGRITY_ERROR' } }, mansStatus);
      }
      return jsonResponse(mansBody);
    }
    if (u.includes('/ca125/history')) return jsonResponse({ series: [] });
    if (u.includes('/monitoring_plan')) return jsonResponse({ monitoring_plan: {} });
    if (u.includes('/pharmacogene_detect')) return jsonResponse({ detected: [] });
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
    useAyeshaProfile.mockImplementation(() => baseProfile());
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
});