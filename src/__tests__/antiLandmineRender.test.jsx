import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { AYESHA_11_17_25_PROFILE } from '../constants/patients/ayesha_11_17_25';

vi.mock('../hooks/useDrugDetail');
vi.mock('../hooks/ayesha/useAyeshaProfile');
vi.mock('../hooks/useTumorBoardBundle');
vi.mock('../hooks/useAyeshaTrials');
vi.mock('../components/ayesha/journey/JourneyLayout', () => ({
  default: ({ children }) => <div>{children}</div>,
}));
vi.mock('../components/therapy-fit/TherapyFitPartitionedDrugPanels', () => ({
  default: () => <div data-testid="bedside-panel">Bedside clinical partition</div>,
}));
import { useDrugDetail } from '../hooks/useDrugDetail';
import { useAyeshaProfile } from '../hooks/ayesha/useAyeshaProfile';
import { useTumorBoardBundle } from '../hooks/useTumorBoardBundle';
import { useAyeshaTrials } from '../hooks/useAyeshaTrials';
import SOCRecommendationCard from '../components/ayesha/SOCRecommendationCard';
import SnapshotHeader from '../components/ayesha/profile/SnapshotHeader';
import ThreatRadarSection from '../components/ayesha/profile/ThreatRadarSection';
import { ZetaPrimaryDirective } from '../pages/ayesha/ZetaDashboardComponents';
import ResistanceAlertBanner from '../components/ayesha/ResistanceAlertBanner';
import DrugDetailPage from '../pages/ayesha/phases/DrugDetailPage';
import TestDetailPage from '../pages/ayesha/phases/TestDetailPage';
import Phase6Board from '../pages/ayesha/phases/Phase6Board';

const theme = createTheme();

function wrap(ui, { route = '/' } = {}) {
  return render(
    <ThemeProvider theme={theme}>
      <MemoryRouter initialEntries={[route]}>
        {ui}
      </MemoryRouter>
    </ThemeProvider>,
  );
}

describe('antiLandmineRender', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('SOCRecommendationCard hides NCCN chip when Bevacizumab is blacklisted', () => {
    wrap(
      <SOCRecommendationCard
        regimen="Carboplatin + Paclitaxel"
        confidence={0.92}
        add_ons={[{ drug: 'Bevacizumab', rationale: '15 mg/kg IV q21d' }]}
        blacklistedDrugs={['bevacizumab']}
        patientProfile={AYESHA_11_17_25_PROFILE}
      />,
    );
    const chipLabels = Array.from(document.querySelectorAll('.MuiChip-label')).map((el) => el.textContent);
    expect(chipLabels.some((t) => /^NCCN Guideline-Aligned$/i.test(t || ''))).toBe(false);
    expect(screen.getAllByText(/HELD — PROTEINURIA \/ CONTRAINDICATION/i).length).toBeGreaterThanOrEqual(1);
  });

  it('DrugDetailPage cold refresh shows PARP and Bevacizumab hold banners', () => {
    useAyeshaProfile.mockReturnValue({
      profile: AYESHA_11_17_25_PROFILE,
      tumorContext: AYESHA_11_17_25_PROFILE.tumor_context,
    });

    useDrugDetail.mockReturnValue({
      data: {
        found: true,
        drug: { name: 'Olaparib' },
        rank: 1,
        totalDrugs: 8,
        completeness: {},
        blacklisted_drugs: [],
        parp_falsification_gate: { falsified: true, reason: 'PARP genotype falsification (MBD4 context)' },
      },
      isLoading: false,
      error: null,
    });

    wrap(
      <Routes>
        <Route path="/ayesha/journey/drug/:slug" element={<DrugDetailPage />} />
      </Routes>,
      { route: '/ayesha/journey/drug/olaparib' },
    );
    expect(screen.getByText(/PARP THERAPY BLOCKED/i)).toBeTruthy();

    cleanup();

    useDrugDetail.mockReturnValue({
      data: {
        found: true,
        drug: { name: 'Bevacizumab' },
        rank: 4,
        totalDrugs: 8,
        completeness: {},
        blacklisted_drugs: ['bevacizumab'],
        parp_falsification_gate: null,
      },
      isLoading: false,
      error: null,
    });

    wrap(
      <Routes>
        <Route path="/ayesha/journey/drug/:slug" element={<DrugDetailPage />} />
      </Routes>,
      { route: '/ayesha/journey/drug/bevacizumab' },
    );
    expect(screen.getByText(/HELD — BEVACIZUMAB CONTRAINDICATION/i)).toBeTruthy();
  });

  it('SnapshotHeader shows Germline once and a single Stage chip', () => {
    wrap(
      <SnapshotHeader
        profile={AYESHA_11_17_25_PROFILE}
        disease={{ ...AYESHA_11_17_25_PROFILE.disease, stage: 'IVB' }}
        germline={AYESHA_11_17_25_PROFILE.germline}
        editState={{ stage: 'IV' }}
        tumorContext={AYESHA_11_17_25_PROFILE.tumor_context}
        formattedChips={[
          { label: 'Germline: Positive (MBD4)', cssVar: '--signal-fired' },
          { label: 'Stage IVB', cssVar: '--signal-watching' },
        ]}
        summary={{ state_estimate: 'BASELINE' }}
        missingFields={[]}
        navigate={() => {}}
      />,
    );
    expect(screen.getAllByText(/Germline: Positive \(MBD4\)/i)).toHaveLength(1);
    expect(screen.getByText(/Stage IVB/i)).toBeTruthy();
    expect(screen.queryByText(/^Stage IV$/i)).toBeNull();
  });

  it('ZetaPrimaryDirective and ResistanceAlertBanner humanize biomarker keys', () => {
    wrap(
      <>
        <ZetaPrimaryDirective
          headline="ACTION"
          subheadline="Sub"
          reasoning={['Reason one']}
          receipts={{
            level: 'L1',
            inputs: ['FOLR1_THRESHOLD_PERCENT_FOR_ELAHERE', 'PD_L1_ASSAY'],
            missing: [],
          }}
          actionLabel="Go"
          onAction={() => {}}
        />
        <ResistanceAlertBanner
          resistance_alert={{
            status: 'active',
            rule: '2-of-3',
            signals: [
              { name: 'PD_L1_ASSAY', met: true, label: 'PD-L1 assay decline' },
            ],
            provenance: { engine: 'test' },
          }}
        />
      </>,
    );
    const blob = document.body.textContent || '';
    expect(blob.includes('FOLR1_THRESHOLD_PERCENT_FOR_ELAHERE')).toBe(false);
    expect(blob.includes('PD_L1_ASSAY')).toBe(false);
  });

  it('ThreatRadarSection avoids COLD/EXTENSIVE labels for PD-L1+ with empty CA-125 series', () => {
    const profile = {
      ...AYESHA_11_17_25_PROFILE,
      ca125_history: [],
      tumor_context: {
        ...AYESHA_11_17_25_PROFILE.tumor_context,
        biomarkers: { pd_l1_cps: 10, pd_l1_status: 'POSITIVE' },
      },
    };
    wrap(
      <ThreatRadarSection
        careLoading={false}
        slResult={{ synthetic_lethality_detected: false }}
        ca125={null}
        io={{ eligible: true }}
        resistance={{ alert_triggered: false, status_message: 'No overt resistance signal' }}
        profile={profile}
        navigate={() => {}}
      />,
    );
    const blob = document.body.textContent || '';
    expect(blob.includes('COLD')).toBe(false);
    expect(blob.includes('Markers Missing')).toBe(false);
    expect(blob.includes('EXTENSIVE')).toBe(false);
    expect(blob.includes('(1 pts)')).toBe(false);
  });

  it('Phase6Board shows bedside partition and TestDetailPage handles unknown slug', () => {
    useAyeshaProfile.mockReturnValue({
      profile: AYESHA_11_17_25_PROFILE,
      labs: {},
    });
    useTumorBoardBundle.mockReturnValue({
      data: {
        bedside_clinical_drugs: [{ name: 'Carboplatin' }],
        levels: {
          L1: {
            efficacy: { drugs: [{ name: 'Carboplatin' }] },
            completeness: { missing: [] },
          },
        },
      },
      isLoading: false,
      error: null,
      refetch: () => {},
    });
    useAyeshaTrials.mockReturnValue({ trials: [], isLoading: false });

    wrap(<Phase6Board />);
    expect(screen.getByTestId('bedside-panel')).toBeTruthy();

    cleanup();

    wrap(
      <Routes>
        <Route path="/ayesha/journey/test/:slug" element={<TestDetailPage />} />
      </Routes>,
      { route: '/ayesha/journey/test/does-not-exist' },
    );
    expect(screen.getByText(/not found in clinical registry/i)).toBeTruthy();
  });
});