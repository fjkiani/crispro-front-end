import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import DoorStateBlacklistPanel from './DoorStateBlacklistPanel';

afterEach(() => {
  cleanup();
});

const baseBundle = {
  active_door: 'Door 1',
  blacklisted_drugs: [
    { drug: 'Olaparib', reason: 'PARP genotype falsification' },
    { drug: 'Vismodegib', reason: 'Door-2 block' },
  ],
  ranked_drugs: [
    { drug: 'Carboplatin', score: 0.81 },
    { drug: 'Bevacizumab', score: 0.7 },
  ],
  parp_falsification_gate: 'GENOTYPE_FALSIFIED',
};

describe('DoorStateBlacklistPanel', () => {
  it('renders active_door, blacklisted_drugs, ranked_drugs and parp_falsification_gate', () => {
    render(<DoorStateBlacklistPanel bundle={{ ...baseBundle, pillar_e_v14: null }} />);

    expect(screen.getByText(/active_door: Door 1/)).toBeInTheDocument();
    expect(screen.getByText('Olaparib: PARP genotype falsification')).toBeInTheDocument();
    expect(screen.getByText('Vismodegib: Door-2 block')).toBeInTheDocument();
    expect(screen.getByText('Carboplatin')).toBeInTheDocument();
    expect(screen.getByText('Bevacizumab')).toBeInTheDocument();
    expect(screen.getByText(/PARP falsification gate tripped/)).toBeInTheDocument();
    expect(screen.getByText('GENOTYPE_FALSIFIED')).toBeInTheDocument();
  });

  it('renders a non-tripped parp_falsification_gate object as details', () => {
    render(
      <DoorStateBlacklistPanel
        bundle={{ ...baseBundle, parp_falsification_gate: { falsified: false } }}
      />,
    );
    expect(screen.getByText('parp_falsification_gate')).toBeInTheDocument();
    expect(screen.queryByText(/PARP falsification gate tripped/)).not.toBeInTheDocument();
  });

  it('renders UNMEASURED (RNA Required) when pillar_e_v14 is null', () => {
    render(<DoorStateBlacklistPanel bundle={{ ...baseBundle, pillar_e_v14: null }} />);
    expect(screen.getAllByText('pillar_e_v14').length).toBeGreaterThan(0);
    expect(screen.getAllByText('UNMEASURED (RNA Required)').length).toBeGreaterThan(0);
  });

  it('renders the measured pillar value instead of UNMEASURED when pillar_e_v14 is present and pillar_e_v12 is too', () => {
    render(
      <DoorStateBlacklistPanel
        bundle={{
          ...baseBundle,
          pillar_e_v14: { score: 0.62 },
          pillar_e_v12: { score: 0.4 },
        }}
      />,
    );
    expect(screen.getByText(/score: 0.620/)).toBeInTheDocument();
    expect(screen.queryByText('UNMEASURED (RNA Required)')).not.toBeInTheDocument();
  });

  it('renders nothing for a null bundle', () => {
    const { container } = render(<DoorStateBlacklistPanel bundle={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders Door-2 admissibility badge and artifact lock chips when present', () => {
    render(
      <DoorStateBlacklistPanel
        bundle={{
          active_door: 'Door 2',
          ranked_drugs: [
            {
              drug_name: 'ABT-737',
              statistical_receipts: {
                ml_fusion: {
                  universal_admissibility: {
                    ABT737: { verdict: 'AUTHORIZED_DOOR2', failed_gates: [] },
                  },
                },
              },
            },
          ],
          artifact_locks: {
            'door2_empirical_admissibility_v1.json': 'a'.repeat(64),
            'crispro_sl_ml_v2_portable.json': 'b'.repeat(64),
          },
        }}
      />,
    );
    expect(screen.getByText('AUTHORIZED_DOOR2')).toBeInTheDocument();
    expect(screen.getByTestId('artifact-lock-Door-2-admissibility-v1')).toBeInTheDocument();
    expect(screen.getByTestId('artifact-lock-SL-ML-v2-portable')).toBeInTheDocument();
  });

  it('renders signed D1..D8 chips from patient_8d_vector without legacy ddr..rss phantoms', () => {
    render(
      <DoorStateBlacklistPanel
        bundle={{
          ...baseBundle,
          patient_8d_vector: {
            d1_ddr_rs: 0.88,
            d2_hibernation_sen: -0.12,
            d3_rtk_egfr_addiction: 0.65,
            d4_ras_raf_oncogenic: 0,
            d5_io_effector: 0.2,
            d6_stroma_myeloid_barrier: 0.1,
            d7_surface_adc_payload: 0.4,
            d8_angio_metabolic_safety: -0.3,
          },
        }}
      />,
    );

    expect(screen.getByText(/D1 · DDR \/ Replication Stress: 0\.880/)).toBeInTheDocument();
    expect(screen.getByText(/D2 · Hibernation \/ Senescence \(Door-2\): -0\.120/)).toBeInTheDocument();
    expect(screen.getByText(/D3 · RTK \/ EGFR \/ HER2 Addiction: 0\.650/)).toBeInTheDocument();
    expect(screen.getByText(/D4 · RAS \/ RAF \/ MAPK Oncogenic: 0\.000/)).toBeInTheDocument();
    expect(screen.getByText(/D5 · IO Effector \/ Antigen Presentation: 0\.200/)).toBeInTheDocument();
    expect(screen.getByText(/D6 · Stroma \/ Myeloid \/ TGF-beta Barrier: 0\.100/)).toBeInTheDocument();
    expect(screen.getByText(/D7 · Surface ADC Target & Payload: 0\.400/)).toBeInTheDocument();
    expect(screen.getByText(/D8 · Angiogenesis \/ Metabolic \/ Safety: -0\.300/)).toBeInTheDocument();

    // Hallucinated keys from prior wire bug must never appear as UNMEASURED chips.
    expect(screen.queryByText(/d3_parp1_s3_lock/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/d7_adc_surface_payload/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/d8_kinetics_resistance/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/ddr: UNMEASURED/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/mapk: UNMEASURED/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/pi3k: UNMEASURED/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/vegf: UNMEASURED/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/her2: UNMEASURED/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/^io: UNMEASURED/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/efflux: UNMEASURED/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/rss: UNMEASURED/i)).not.toBeInTheDocument();
  });
});
