import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, fireEvent } from '@testing-library/react';
import realReceipt from './fixtures/therapy_fit_u1_terminal_receipt.json';
import {
  buildTherapyFitV4Request,
  TERMINAL_U1_ARCHETYPE_PRESETS,
} from '../lib/patientApi';
import TherapyFitV4Section, {
  formatReceiptEntries,
} from '../components/therapy-fit/TherapyFitV4Section';
import MatrixRegimenHazardPanel from '../components/tumor-board/MatrixRegimenHazardPanel';
import TumorBoardResistanceSlPanel from '../components/tumor-board/TumorBoardResistanceSlPanel';
import * as patientApi from '../lib/patientApi';

/** Fixture lock keys use stage names; ReceiptStrip prefers sha256 then canonical_payload_sha256. */
const _locks = realReceipt.artifact_locks;
const REAL_LOCKS = {
  // Decoder UI expects raw artifact sha (189b112a…).
  'crispro_8d_bilinear_decoder_v2.json': _locks.stage2a_bilinear_8d15d.sha256,
  // Remaining locks surface canonical_payload_sha256 prefixes (413f / b023 / 5eb8 / 9278).
  evo2_sae_dosage_v1: _locks.stage1_evo2_sae_variant_dosage_v1.canonical_payload_sha256,
  multigene_kill_v2: _locks.stage2_multigene_kill_v2.canonical_payload_sha256,
  empirical_matrix_v2: _locks.stage2_empirical_gene_drug_matrix_v2.canonical_payload_sha256,
  adc_and_ras_two_door_empirical_v1: _locks.adc_and_ras_two_door_empirical_v1.canonical_payload_sha256,
};

const REAL_ARCH_1A = realReceipt.archetypes['1a_mbd4_biallelic_ak'];
const REAL_ARCH_4 = realReceipt.archetypes['4_post_parp_cis_reversion'];

/** Receipt fixture puts v2 metrics on the drug object, not under statistical_receipts. */
function drugStatisticalReceipts(drug, extras = {}) {
  return {
    h_plus_v2: drug.h_plus_v2,
    p_kill_v2: drug.p_kill_v2,
    contradiction_score_v2: drug.contradiction_score_v2,
    g_contra_v2: drug.g_contra_v2,
    sl_dosage_weights: drug.sl_dosage_weights,
    ...extras,
  };
}

/**
 * Real backend `v2_therapy_switch_hazards` contract from `bundle_orchestrator.py` / `engine.py`:
 * note `artifact_sha256` is a TOP-LEVEL string on `v2_therapy_switch_hazards` (not inside each child row).
 * SHA-locked ber_gem / wee1 numbers from the TERMINAL U1 receipt contract.
 */
const REAL_V2_SWITCH_HAZARDS = {
  artifact_sha256: REAL_LOCKS.multigene_kill_v2,
  ber_gem_carbo_combo: {
    assessed: true,
    regimen_mode: 'combination',
    h_plus: 1.86867,
    h_minus: 0.00097,
    p_kill: 0.82988,
    g_contra: 0.99918,
  },
  reversion_atr_ceralasertib: {
    assessed: true,
    regimen_mode: 'monotherapy',
    h_plus: 0.08843,
    h_minus: 0.0,
    p_kill: 0.08058,
    g_contra: 1.0,
  },
  reversion_wee1_adavosertib: {
    assessed: true,
    regimen_mode: 'combination',
    h_plus: 0.45495,
    h_minus: 0.0,
    p_kill: 0.3508,
    g_contra: 1.0,
  },
};

const REAL_BER_GEM_DRUG = REAL_ARCH_1A.top_ranked_drugs[0];

const REAL_TERMINAL_U1_V4_RESPONSE = {
  patient_id: 'PT-ARCHETYPE-1',
  cancer_type: 'hgsoc',
  active_door: REAL_ARCH_4.active_door,
  patient_8d_vector: REAL_ARCH_4.patient_8d_vector || null,
  tier_completeness: {
    tier1_dna_present: true,
    tier2_rna_present: true,
    tier3_kinetics_present: false,
  },
  artifact_locks: { ...REAL_LOCKS },
  parp_falsification_gate: {
    ...REAL_ARCH_4.parp_falsification_gate,
  },
  ranked_drugs: [
    {
      ...REAL_BER_GEM_DRUG,
      oof_head_auroc: 0.71,
      statistical_receipts: drugStatisticalReceipts(REAL_BER_GEM_DRUG, {
        // Fixture archetypes ship empty adc_3gate_operator; keep the priority key
        // surfaceable with schema field name only (no fabricated numeric hazards).
        adc_3gate_operator: {
          ...(REAL_ARCH_4.adc_3gate_operator || {}),
          gate1_mailbox_z: null,
        },
        noise_floor: 0.01,
        unused_metric_a: 0.02,
        unused_metric_b: 0.03,
        unused_metric_c: 0.04,
        unused_metric_d: 0.05,
      }),
    },
  ],
  blacklisted_drugs: REAL_ARCH_4.blacklisted_drugs,
  sae_next_hit_trajectory: {
    v2_therapy_switch_hazards: REAL_V2_SWITCH_HAZARDS,
  },
};

vi.mock('../lib/patientApi', async () => {
  const actual = await vi.importActual('../lib/patientApi');
  return {
    ...actual,
    fetchPatientChart: vi.fn(async (id) => ({
      patient_id: id,
      cancer_type: 'hgsoc',
      stage: 'IV-B',
      tumor_context: {
        somatic_mutations: TERMINAL_U1_ARCHETYPE_PRESETS['1a'].tier1_dna.mutations,
        tumor_purity: 0.78,
        seq_scores: { s3: 0.4 },
        s3_score: 0.4,
        mbd4_lof: true,
      },
      biomarkers: { msi_status: 'MSS' },
    })),
    scoreTherapyFitV4: vi.fn(async () => REAL_TERMINAL_U1_V4_RESPONSE),
    evaluatePatientRegimenHazard: vi.fn(async (_id, opts) => ({
      success: true,
      patient_id: _id,
      regimen_mode: opts?.regimenMode || 'combination',
      variants_evaluated: opts?.mutations || [],
      classified_alterations: [
        {
          gene: 'BRCA1',
          hgvs_p: 'p.E23_V24delinsV',
          dosage_weight: 0.0,
          zygosity_weight: 0.25,
          verdict: 'CIS_READING_FRAME_REVERSION_RESTORES_ORF',
        },
        {
          gene: 'BRCA2',
          hgvs_p: 'p.K3326*',
          dosage_weight: 0.0,
          zygosity_weight: 0.25,
          verdict: 'BENIGN_CTERM_POLYMORPHIC_TRUNCATION_EXCLUDED',
        },
      ],
      regimen_hazard: {
        assessed: true,
        p_kill: 0.82988,
        h_plus: 1.86867,
        h_minus: 0.00097,
        g_contra: 0.99918,
        regimen_mode: opts?.regimenMode || 'combination',
        classified_alterations: [
          {
            gene: 'BRCA1',
            hgvs_p: 'p.E23_V24delinsV',
            dosage_weight: 0.0,
            zygosity_weight: 0.25,
            verdict: 'CIS_READING_FRAME_REVERSION_RESTORES_ORF',
          },
          {
            gene: 'BRCA2',
            hgvs_p: 'p.K3326*',
            dosage_weight: 0.0,
            zygosity_weight: 0.25,
            verdict: 'BENIGN_CTERM_POLYMORPHIC_TRUNCATION_EXCLUDED',
          },
        ],
      },
      per_drug_empirical_matrix: {},
      ruo: true,
    })),
    predictPatientResistance: vi.fn(async () => ({
      resistance_prediction: {
        risk_level: 'MEDIUM',
        probability: 0.55,
        confidence: 0.7,
        urgency: 'ELEVATED',
        signals_detected: [],
        escalation_triggers: [],
        alternatives: [],
      },
    })),
    fetchPatientMonitoringPlan: vi.fn(async () => ({ monitoring_plan: {} })),
  };
});

describe('Turn 9 — TERMINAL U1 v2 Real Backend Contract Alignment', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  describe('buildTherapyFitV4Request preserves v2 fields across archetypes', () => {
    const ARCHETYPE_IDS = ['1a', '1b', '2a', '2b', '3', '4'];
    const ALL_PRESET_IDS = ['ak_real_baseline', ...ARCHETYPE_IDS].sort();

    it('exports ak_real_baseline + 6 archetypes; synthetic 1a keeps demo RNA/kelim; AK baseline has null tiers', () => {
      expect(Object.keys(TERMINAL_U1_ARCHETYPE_PRESETS).sort()).toEqual(ALL_PRESET_IDS);
      expect(TERMINAL_U1_ARCHETYPE_PRESETS.ak_real_baseline.is_synthetic_demo).toBe(false);
      expect(TERMINAL_U1_ARCHETYPE_PRESETS.ak_real_baseline.tier2_rna).toBeNull();
      expect(TERMINAL_U1_ARCHETYPE_PRESETS.ak_real_baseline.tier3_kinetics).toBeNull();
      expect(TERMINAL_U1_ARCHETYPE_PRESETS['1a'].is_synthetic_demo).toBe(true);
      expect(TERMINAL_U1_ARCHETYPE_PRESETS['1a'].label).toMatch(/Synthetic Demo/);
      expect(TERMINAL_U1_ARCHETYPE_PRESETS['1a'].tier2_rna).toMatchObject({
        z_FOLR1: 2.1,
        z_TOP1: 1.4,
      });
      expect(TERMINAL_U1_ARCHETYPE_PRESETS['1a'].tier3_kinetics.kelim_k).toBe(0.87);
      expect(TERMINAL_U1_ARCHETYPE_PRESETS['1b'].tier1_dna.tumor_purity).toBe(0.75);
      expect(TERMINAL_U1_ARCHETYPE_PRESETS['3'].tier2_rna).toMatchObject({
        z_CCNE1: 2.4,
        z_E2F1: 1.8,
      });
      expect(TERMINAL_U1_ARCHETYPE_PRESETS['4'].tier2_rna).toMatchObject({
        z_CDH6: 2.2,
        z_TOP1: 1.3,
      });
      for (const id of ARCHETYPE_IDS) {
        const muts = TERMINAL_U1_ARCHETYPE_PRESETS[id].tier1_dna.mutations;
        expect(muts.some((m) => m.gene === 'TP53')).toBe(true);
      }
    });

    it.each(ARCHETYPE_IDS)(
      'archetype %s — structuredMuts keep zygosity/loh/vaf/consequence/copy_number/reversion/evo2 fields',
      (id) => {
        const preset = TERMINAL_U1_ARCHETYPE_PRESETS[id];
        const chart = {
          patient_id: `arch-${id}`,
          cancer_type: preset.cancer_type,
          stage: preset.stage,
          mutations: preset.tier1_dna.mutations,
          tumor_context: {
            tumor_purity: preset.tier1_dna.tumor_purity,
            seq_scores: { s3: 0.42 },
            s3_score: 0.42,
            ccne1_amp: preset.tier1_dna.ccne1_amp,
            ccne1_cn: preset.tier1_dna.ccne1_cn,
            mbd4_lof: preset.tier1_dna.mbd4_lof,
            cna: preset.tier1_dna.cna,
          },
          biomarkers: {},
        };
        const req = buildTherapyFitV4Request(chart, `arch-${id}`);
        expect(req.tier1_dna).toBeTruthy();
        expect(Array.isArray(req.tier1_dna.mutations)).toBe(true);
        expect(req.tier1_dna.mutations.length).toBeGreaterThan(0);

        if (preset.tier1_dna.tumor_purity != null) {
          expect(req.tier1_dna.tumor_purity).toBe(preset.tier1_dna.tumor_purity);
        }
        expect(req.tier1_dna.seq_scores).toEqual({ s3: 0.42 });

        for (const src of preset.tier1_dna.mutations) {
          const found = req.tier1_dna.mutations.find(
            (m) =>
              m.gene === src.gene &&
              (src.hgvs_p ? m.hgvs_p === src.hgvs_p : true) &&
              (src.copy_number != null ? m.copy_number === src.copy_number : true),
          );
          expect(found, `missing mutation ${src.gene} ${src.hgvs_p || ''}`).toBeTruthy();
          for (const key of [
            'zygosity',
            'loh',
            'vaf',
            'consequence',
            'copy_number',
            'cna_type',
            'reversion',
            'is_reversion',
            'restores_reading_frame',
            'evo2_delta_nats',
            'sae_layer26_focal_peak',
            'delta_ll_rev_to_wt_nats',
            'classification',
            'clinical_significance',
          ]) {
            if (Object.prototype.hasOwnProperty.call(src, key)) {
              expect(found[key]).toEqual(src[key]);
            }
          }
        }
      },
    );

    it('does not fabricate defaults for absent v2 mutation fields', () => {
      const req = buildTherapyFitV4Request(
        {
          patient_id: 'PT-MIN',
          mutations: [{ gene: 'TP53', hgvs_p: 'p.R175H' }],
        },
        'PT-MIN',
      );
      const m = req.tier1_dna.mutations[0];
      expect(m.gene).toBe('TP53');
      expect(m).not.toHaveProperty('zygosity');
      expect(m).not.toHaveProperty('loh');
      expect(m).not.toHaveProperty('vaf');
      expect(m).not.toHaveProperty('restores_reading_frame');
    });
  });

  describe('formatReceiptEntries priority keys', () => {
    it('never drops h_plus_v2 / p_kill_v2 / contradiction_score_v2 / adc_3gate_operator behind a slice', () => {
      const receipts = {
        noise_floor: 0.01,
        unused_a: 1,
        unused_b: 2,
        unused_c: 3,
        unused_d: 4,
        unused_e: 5,
        h_plus_v2: REAL_BER_GEM_DRUG.h_plus_v2,
        p_kill_v2: REAL_BER_GEM_DRUG.p_kill_v2,
        contradiction_score_v2: 0.0,
        sl_dosage_weights: REAL_BER_GEM_DRUG.sl_dosage_weights,
        adc_3gate_operator: {
          ...(REAL_ARCH_4.adc_3gate_operator || {}),
          gate1_mailbox_z: null,
        },
      };
      const entries = formatReceiptEntries(receipts);
      const keys = entries.map((e) => e.key);
      expect(keys).toContain('h_plus_v2');
      expect(keys).toContain('p_kill_v2');
      expect(keys).toContain('contradiction_score_v2');
      expect(keys).toContain('sl_dosage_weights');
      expect(keys).toContain('adc_3gate_operator');
      expect(keys.indexOf('h_plus_v2')).toBeLessThan(keys.indexOf('noise_floor'));
    });
  });

  describe('TherapyFitV4Section ReceiptStrip + receipts + archetype mutation propagation', () => {
    it('renders real SHA-locked artifact locks, PARP gate, and priority statistical receipts from receipt JSON', async () => {
      render(<TherapyFitV4Section patientId="PT-AK" />);

      await waitFor(() => {
        expect(screen.getAllByText(/Gemcitabine/).length).toBeGreaterThan(0);
      });

      expect(screen.getByTestId('therapy-fit-receipt-strip')).toBeTruthy();
      expect(screen.getAllByText(/189b112a546c70e0/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/413f2d67b53b9067/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/b0237d1651374eac/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/5eb8028a569f25ee/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/1d1ccd8368fd03b/).length).toBeGreaterThan(0);

      expect(screen.getByTestId('parp-falsification-gate')).toBeTruthy();
      expect(screen.getAllByText(/EVO2_READING_FRAME_REVERSION_DETECTED/).length).toBeGreaterThan(0);

      expect(screen.getByTestId('receipt-h_plus_v2').textContent).toMatch(/1\.869/);
      expect(screen.getByTestId('receipt-p_kill_v2').textContent).toMatch(/0\.830/);
      expect(screen.getByTestId('receipt-sl_dosage_weights')).toBeTruthy();
      expect(screen.getByTestId('receipt-adc_3gate_operator')).toBeTruthy();
      expect(screen.getByText(/gate1_mailbox_z/)).toBeTruthy();
    });

    it('propagates archetype mutations (_request_mutations) to onV4Loaded so MatrixRegimenHazardPanel sends active mutations', async () => {
      let capturedV4 = null;
      render(
        <TherapyFitV4Section
          patientId="PT-AK"
          onV4Loaded={(data) => {
            capturedV4 = data;
          }}
        />,
      );
      await waitFor(() => {
        expect(screen.getByTestId('terminal-u1-archetype-selector')).toBeTruthy();
      });
      fireEvent.click(screen.getByRole('button', { name: TERMINAL_U1_ARCHETYPE_PRESETS['4'].label }));
      await waitFor(() => {
        expect(capturedV4).toBeTruthy();
        expect(Array.isArray(capturedV4._request_mutations)).toBe(true);
        expect(capturedV4._request_mutations.some((m) => m.restores_reading_frame === true)).toBe(true);
      });

      render(<MatrixRegimenHazardPanel patientId="PT-AK" v4Result={capturedV4} />);
      await waitFor(() => {
        expect(patientApi.evaluatePatientRegimenHazard).toHaveBeenCalled();
        const lastOpts = patientApi.evaluatePatientRegimenHazard.mock.calls.at(-1)[1];
        expect(Array.isArray(lastOpts.mutations)).toBe(true);
        expect(lastOpts.mutations.some((m) => m.restores_reading_frame === true)).toBe(true);
        expect(screen.getByTestId('classified-alterations')).toBeTruthy();
      });
      expect(
        screen.getByTestId('alteration-verdict-CIS_READING_FRAME_REVERSION_RESTORES_ORF'),
      ).toBeTruthy();
      expect(
        screen.getByTestId('alteration-verdict-BENIGN_CTERM_POLYMORPHIC_TRUNCATION_EXCLUDED'),
      ).toBeTruthy();
    });
  });

  describe('TumorBoardResistanceSlPanel real top-level artifact_sha256 & v2_therapy_switch_hazards contract', () => {
    it('renders reversion_wee1_adavosertib (h+=0.455, p_kill=0.351) and top-level artifact_sha256 (b0237d1651374eac…)', async () => {
      render(
        <TumorBoardResistanceSlPanel
          patientChart={{ patient_id: 'PT-AK', mutations: [] }}
          trialsPayload={null}
          v4Result={REAL_TERMINAL_U1_V4_RESPONSE}
        />,
      );
      await waitFor(() => {
        expect(screen.getByTestId('v2-therapy-switch-hazards')).toBeTruthy();
      });
      const wee1Row = screen.getByTestId('v2-hazard-reversion_wee1_adavosertib');
      expect(wee1Row.textContent).toMatch(/0\.455/);
      expect(wee1Row.textContent).toMatch(/0\.351/);
      expect(wee1Row.textContent).toMatch(/b0237d1651374eac/);

      const berRow = screen.getByTestId('v2-hazard-ber_gem_carbo_combo');
      expect(berRow.textContent).toMatch(/1\.869/);
      expect(berRow.textContent).toMatch(/0\.830/);
      expect(berRow.textContent).toMatch(/b0237d1651374eac/);
    });
  });

  describe('Modular anti-monolith line-budget enforcement', () => {
    it('enforces strict modular file budgets across patientApi, terminalU1Archetypes, tumorBoardApi, and TherapyFitV4Section', async () => {
      const fs = await import('node:fs');
      const path = await import('node:path');
      const srcRoot = path.resolve(__dirname, '..');
      const budgets = [
        ['lib/terminalU1Archetypes.js', 320],
        ['lib/tumorBoardApi.js', 360],
        ['lib/patientApi.js', 960],
        ['components/therapy-fit/TherapyFitV4ReceiptStrip.jsx', 260],
        ['components/therapy-fit/TherapyFitV4Section.jsx', 300],
      ];
      for (const [relPath, maxLines] of budgets) {
        const full = path.join(srcRoot, relPath);
        expect(fs.existsSync(full), `missing modular file ${relPath}`).toBe(true);
        const lineCount = fs.readFileSync(full, 'utf8').split('\n').length;
        expect(lineCount, `${relPath} (${lineCount} lines) exceeds ${maxLines}`).toBeLessThanOrEqual(maxLines);
      }
    });
  });
});
