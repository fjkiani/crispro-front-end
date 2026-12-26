import { describe, it, expect } from 'vitest';
import { AYESHA_11_17_25_PROFILE } from '../../constants/patients/ayesha_11_17_25';
import {
  buildSlMutationsFromChart,
  evo2MathInvariant,
  normalizeEssentialityRow,
} from './buildSlMutationsFromChart';

describe('buildSlMutationsFromChart', () => {
  it('includes all 3 GRCh38 AK alleles (MBD4, TP53, PDGFRA)', () => {
    const chart = {
      germline: AYESHA_11_17_25_PROFILE.germline,
      germline_variants: AYESHA_11_17_25_PROFILE.germline.mutations,
      tumor_context: AYESHA_11_17_25_PROFILE.tumor_context,
    };
    const muts = buildSlMutationsFromChart(chart);
    const byGene = Object.fromEntries(muts.map((m) => [m.gene, m]));
    expect(muts.map((m) => m.gene).sort()).toEqual(['MBD4', 'PDGFRA', 'TP53']);
    expect(byGene.MBD4).toMatchObject({ chrom: '3', pos: 129433949, ref: 'AT', alt: 'A', build: 'GRCh38' });
    expect(byGene.TP53).toMatchObject({ chrom: '17', pos: 7675088, ref: 'C', alt: 'T', build: 'GRCh38' });
    expect(byGene.PDGFRA).toMatchObject({ chrom: '4', pos: 54280422, ref: 'T', alt: 'C', build: 'GRCh38' });
  });

  it('normalizes live flags.evo2_* and checks the math invariant', () => {
    const row = normalizeEssentialityRow({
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
    });
    expect(row.total_delta_nats).toBe(62.7095);
    expect(row.window_used).toBe(4096);
    expect(row.disruption_band).toBe('HIGH_CONFIDENCE');
    expect(row.evo2_model).toBe('evo2_7b');
    const math = evo2MathInvariant(row);
    expect(math.ok).toBe(true);
    expect(math.expected).toBeCloseTo(62.7095, 3);
  });
});
