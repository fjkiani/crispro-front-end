/**
 * TERMINAL U1 v2 — Canonical Mutation Field Allowlist & 6 Clinical Archetypes
 * ===========================================================================
 * Dedicated modular registry for Stage-1 (3-Tier Functional Dosage + Two-Domain
 * Zygosity) & Stage-2 (De-Mined Multi-Gene Noisy-OR Kill + 2 Mb Bin Max-Pooling
 * + Declarative Cis Reading-Frame Reversion) Tumor Board presets.
 *
 * Payloads match `tests/therapy_fit_v4/test_multigene_kill_v2_6archetypes.py`.
 */
import { AK_REAL_TIER1_DNA, SYNTHETIC_DEMO_1A_TIER1_DNA } from './terminalU1AkTier1Dna';

/** TERMINAL U1 v2 mutation fields — copy only when present (never invent defaults). */
export const TERMINAL_U1_MUTATION_OPTIONAL_KEYS = [
  'consequence',
  'classification',
  'clinical_significance',
  'zygosity',
  'loh',
  'vaf',
  'copy_number',
  'cna_type',
  'reversion',
  'is_reversion',
  'restores_reading_frame',
  'evo2_delta_nats',
  'total_delta_nats',
  'sae_layer26_focal_peak',
  'peak_sae',
  'calibrated_seq_percentile',
  'live_evo2',
  'delta_ll_rev_to_wt_nats',
];

export function copyPresentFields(src, keys) {
  const out = {};
  if (!src || typeof src !== 'object') return out;
  for (const k of keys) {
    if (Object.prototype.hasOwnProperty.call(src, k) && src[k] !== undefined) {
      out[k] = src[k];
    }
  }
  return out;
}

export const TERMINAL_U1_ARCHETYPE_PRESETS = {
  ak_real_baseline: {
    id: 'ak_real_baseline',
    label: 'AK real baseline — tier-1 DNA only (no unmeasured RNA / KELIM)',
    is_synthetic_demo: false,
    cancer_type: 'hgsoc',
    stage: 'IV-B',
    tier1_dna: AK_REAL_TIER1_DNA,
    tier2_rna: null,
    tier3_kinetics: null,
  },
  '1a': {
    id: '1a',
    label: '1a · Synthetic Demo — Biallelic MBD4 + TP53 + PDGFRA VUS',
    is_synthetic_demo: true,
    cancer_type: 'hgsoc',
    stage: 'IV-B',
    tier1_dna: SYNTHETIC_DEMO_1A_TIER1_DNA,
    tier2_rna: {
      z_FOLR1: 2.1,
      z_TOP1: 1.4,
      z_SLFN11: 1.2,
      z_FAP: -0.3,
    },
    tier3_kinetics: { kelim_k: 0.87 },
  },
  '1b': {
    id: '1b',
    label: '1b · Monoallelic MBD4 heterozygous carrier (no LOH)',
    cancer_type: 'hgsoc',
    stage: 'IV-B',
    tier1_dna: {
      brca_wt: true,
      tp53_mut: true,
      mbd4_lof: false,
      tumor_purity: 0.75,
      msi_status: 'MSS',
      mutations: [
        {
          gene: 'MBD4',
          hgvs_p: 'p.K431Nfs*54',
          consequence: 'frameshift_variant',
          classification: 'pathogenic',
          zygosity: 'heterozygous',
          loh: false,
          vaf: 0.47,
        },
        {
          gene: 'TP53',
          hgvs_p: 'p.R273H',
          consequence: 'missense_variant',
          classification: 'pathogenic',
          zygosity: 'homozygous',
          loh: true,
          vaf: 0.75,
        },
      ],
    },
    tier2_rna: {},
    tier3_kinetics: { kelim_k: null },
  },
  '2a': {
    id: '2a',
    label: '2a · Biallelic BRCA1 p.E23Vfs*17 + TP53 (PARP eligible)',
    cancer_type: 'hgsoc',
    stage: 'III',
    tier1_dna: {
      brca_wt: false,
      brca1_mut: true,
      tp53_mut: true,
      hrd_score: 58,
      tumor_purity: 0.72,
      msi_status: 'MSS',
      mutations: [
        {
          gene: 'BRCA1',
          hgvs_p: 'p.E23Vfs*17',
          consequence: 'frameshift_variant',
          classification: 'pathogenic',
          zygosity: 'homozygous',
          loh: true,
          vaf: 0.86,
        },
        {
          gene: 'TP53',
          hgvs_p: 'p.R175H',
          consequence: 'missense_variant',
          classification: 'pathogenic',
          zygosity: 'homozygous',
          loh: true,
          vaf: 0.80,
        },
      ],
    },
    tier2_rna: {},
    tier3_kinetics: { kelim_k: null },
  },
  '2b': {
    id: '2b',
    label: '2b · C-term polymorphic BRCA2 p.K3326* (PARP falsified)',
    cancer_type: 'hgsoc',
    stage: 'IV-B',
    tier1_dna: {
      brca_wt: false,
      brca2_mut: true,
      tp53_mut: true,
      hrd_score: 12,
      tumor_purity: 0.60,
      msi_status: 'MSS',
      mutations: [
        {
          gene: 'BRCA2',
          hgvs_p: 'p.K3326*',
          consequence: 'stop_gained',
          classification: 'benign',
          clinical_significance: 'benign',
          zygosity: 'heterozygous',
          loh: false,
          vaf: 0.49,
        },
        {
          gene: 'TP53',
          hgvs_p: 'p.R248Q',
          consequence: 'missense_variant',
          classification: 'pathogenic',
          zygosity: 'homozygous',
          loh: true,
          vaf: 0.72,
        },
      ],
    },
    tier2_rna: {},
    tier3_kinetics: { kelim_k: null },
  },
  '3': {
    id: '3',
    label: '3 · 19q12 co-amplicon CCNE1 + URI1 (2 Mb bin max-pooled)',
    cancer_type: 'hgsoc',
    stage: 'IV',
    tier1_dna: {
      brca_wt: true,
      ccne1_amp: true,
      ccne1_cn: 8.5,
      tp53_mut: true,
      tumor_purity: 0.70,
      msi_status: 'MSS',
      mutations: [
        {
          gene: 'CCNE1',
          cna_type: 'amplification',
          copy_number: 8.5,
          consequence: 'copy_number_gain',
        },
        {
          gene: 'URI1',
          cna_type: 'amplification',
          copy_number: 8.2,
          consequence: 'copy_number_gain',
        },
        {
          gene: 'TP53',
          hgvs_p: 'p.Y220C',
          consequence: 'missense_variant',
          classification: 'pathogenic',
          zygosity: 'homozygous',
          loh: true,
          vaf: 0.81,
        },
      ],
      cna: [
        { gene: 'CCNE1', copy_number: 8.5, cna_type: 'amplification' },
        { gene: 'URI1', copy_number: 8.2, cna_type: 'amplification' },
      ],
    },
    tier2_rna: {
      z_CCNE1: 2.4,
      z_E2F1: 1.8,
      z_CHEK1: 1.5,
    },
    tier3_kinetics: { kelim_k: null },
  },
  '4': {
    id: '4',
    label: '4 · Post-PARP cis reading-frame reversion (BRCA1)',
    cancer_type: 'hgsoc',
    stage: 'IV',
    tier1_dna: {
      brca_wt: false,
      brca1_mut: true,
      tp53_mut: true,
      hrd_score: 28,
      tumor_purity: 0.65,
      msi_status: 'MSS',
      mutations: [
        {
          gene: 'BRCA1',
          hgvs_p: 'p.E23Vfs*17',
          hgvs_c: 'c.68_69delAG',
          consequence: 'frameshift_variant',
          classification: 'pathogenic',
          zygosity: 'heterozygous',
          loh: true,
          vaf: 0.84,
        },
        {
          gene: 'BRCA1',
          hgvs_p: 'p.E23_V24delinsV',
          hgvs_c: 'c.70delC',
          consequence: 'inframe_deletion',
          classification: 'reversion',
          reversion: true,
          is_reversion: true,
          restores_reading_frame: true,
          zygosity: 'heterozygous',
          loh: false,
          vaf: 0.34,
          evo2_delta_nats: 0.05,
          delta_ll_rev_to_wt_nats: -0.4,
        },
        {
          gene: 'TP53',
          hgvs_p: 'p.R175H',
          consequence: 'missense_variant',
          classification: 'pathogenic',
          zygosity: 'homozygous',
          loh: true,
          vaf: 0.80,
        },
      ],
    },
    tier2_rna: {
      z_CHEK1: 1.6,
      z_CDH6: 2.2,
      z_TOP1: 1.3,
    },
    tier3_kinetics: { kelim_k: null },
  },
};
