import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildMatchPatientRequest,
  buildTherapyFitV4Request,
  matchTrials,
  normalizeTrialMatch,
  saveTrialToWorkflow,
  screenPatientPharmacogenes,
  searchAacrEvidence,
  searchEvidence,
  submitTumorBoardDecision,
  unwrapTrials,
} from './patientApi';

describe('buildTherapyFitV4Request', () => {
  it('returns the 3-tier TherapyFitV4Request shape when therapy_fit_v4_input is present', () => {
    const req = buildTherapyFitV4Request(
      {
        patient_id: 'PT-0041',
        therapy_fit_v4_input: {
          cancer_type: 'hgsoc',
          stage: 'IV-B',
          tier1_dna: {
            mutations: [{ gene: 'MBD4', hgvs_p: 'p.K431Nfs*54' }],
            hrd_score: 52,
            tmb_score: null,
            msi_status: 'MSS',
          },
          tier2_rna: {},
          tier3_kinetics: { kelim_k: null },
        },
        tumor_context: { hrd_score: 52, msi_status: 'MSS' },
      },
      'PT-0041',
    );

    expect(req).toMatchObject({
      patient_id: 'PT-0041',
      cancer_type: 'hgsoc',
      stage: 'IV-B',
    });
    expect(req.tier1_dna).toBeTruthy();
    expect(req.tier2_rna).toBeTruthy();
    expect(req.tier3_kinetics).toBeTruthy();
    expect(req.tier1_dna.hrd_score).toBe(52);
    expect(req.tier1_dna.tmb_score).toBeNull();
    expect(req.disease).toBeUndefined();
    expect(req.biomarkers).toBeUndefined();
  });

  it('builds tiers from raw chart fields and keeps null HRD while setting kras_mut', () => {
    const req = buildTherapyFitV4Request(
      {
        cancer_type: 'colorectal',
        stage: 'IV',
        mutations: [{ gene: 'KRAS', hgvs_p: 'p.G12D' }],
        biomarkers: { msi_status: 'MSS', hrd_score: null },
      },
      'PT-CRC',
    );

    expect(req.patient_id).toBe('PT-CRC');
    expect(req.cancer_type).toBe('crc');
    expect(req.stage).toBe('IV');
    expect(req.tier1_dna.hrd_score).toBeNull();
    expect(req.tier1_dna.kras_mut).toBe(true);
    expect(req.tier1_dna.msi_status).toBe('MSS');
    expect(req.tier1_dna.mutations.some((m) => m.gene === 'KRAS')).toBe(true);
    expect(req.tier2_rna).toEqual({});
    expect(req.tier3_kinetics).toBeTruthy();
  });
});

describe('buildMatchPatientRequest + unwrapTrials', () => {
  it('builds MatchPatientRequest mutation/biomarker wire shape', () => {
    const req = buildMatchPatientRequest(
      {
        cancer_type: 'hgsoc',
        mutations: [
          { gene: 'MBD4', hgvs_p: 'p.K431Nfs*54' },
          { gene: 'TP53', hgvs_p: 'p.R175H' },
        ],
        biomarkers: { MSI: 'MSS', HRD: '52' },
      },
      { topK: 10 },
    );

    expect(req).toEqual({
      mutations: ['MBD4 p.K431Nfs*54', 'TP53 p.R175H'],
      biomarkers: { MSI: 'MSS', HRD: '52' },
      cancer_type: 'hgsoc',
      top_k: 10,
      enable_sl: true,
    });
  });

  it('unwraps ranked[] from vector-search and normalizes nct_id/match_score/base_dot', () => {
    const trials = unwrapTrials({
      status: 'ok',
      ranked: [
        {
          nct_id: 'NCT05000001',
          title: 'Trial A',
          match_score: 0.82,
          base_dot: 0.77,
          orthogonal_subgate_dot: 0.05,
        },
      ],
    });
    expect(trials).toHaveLength(1);
    expect(trials[0]).toMatchObject({
      nct_id: 'NCT05000001',
      title: 'Trial A',
      match_score: 0.82,
      base_dot: 0.77,
      orthogonal_subgate_dot: 0.05,
    });
  });

  it('normalizes match_patient trial_id/fit_score into nct_id/match_score', () => {
    const row = normalizeTrialMatch({
      trial_id: 'NCT05000002',
      title: 'Trial B',
      fit_score: 0.91,
      sl_corroborated: true,
      mechanism_rationale: 'DDR overlap',
    });
    expect(row.nct_id).toBe('NCT05000002');
    expect(row.match_score).toBe(0.91);
    expect(row.fit_score).toBe(0.91);
    expect(row.sl_corroborated).toBe(true);
  });
});

describe('matchTrials wire calls', () => {
  beforeEach(() => {
    global.fetch = vi.fn();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('POSTs MatchPatientRequest to /api/v1/trials/match_patient and unwraps ranked from vector-search', async () => {
    global.fetch
      .mockResolvedValueOnce({
        ok: true,
        text: async () =>
          JSON.stringify({
            status: 'success',
            patient_vector: { ddr: 0.8, mapk: 0.1, pi3k: 0, vegf: 0, her2: 0, io: 0.2, efflux: 0 },
            matches: [
              {
                trial_id: 'NCT05000001',
                title: 'Trial A',
                fit_score: 0.91,
                sl_corroborated: true,
                mechanism_rationale: 'DDR',
              },
            ],
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        text: async () =>
          JSON.stringify({
            status: 'ok',
            ranked: [
              {
                nct_id: 'NCT05000001',
                title: 'Trial A',
                match_score: 0.82,
                base_dot: 0.77,
                orthogonal_subgate_dot: 0.05,
                door_category: 'DOOR_1',
              },
            ],
          }),
      });

    const result = await matchTrials({
      patientId: 'PT-0041',
      chart: {
        cancer_type: 'hgsoc',
        mutations: [
          { gene: 'MBD4', hgvs_p: 'p.K431Nfs*54' },
          { gene: 'TP53', hgvs_p: 'p.R175H' },
        ],
        biomarkers: { MSI: 'MSS', HRD: '52' },
      },
      therapyFitResponse: {
        patient_8d_vector: { d1_ddr_rs: 0.85 },
        ranked_drugs: [{ drug_name: 'Olaparib' }],
      },
      query: 'hgsoc',
      topK: 10,
    });

    expect(global.fetch).toHaveBeenCalled();
    const [matchUrl, matchInit] = global.fetch.mock.calls[0];
    expect(String(matchUrl)).toContain('/api/v1/trials/match_patient');
    expect(JSON.parse(matchInit.body)).toEqual({
      mutations: ['MBD4 p.K431Nfs*54', 'TP53 p.R175H'],
      biomarkers: { MSI: 'MSS', HRD: '52' },
      cancer_type: 'hgsoc',
      top_k: 10,
      enable_sl: true,
    });

    const [vectorUrl, vectorInit] = global.fetch.mock.calls[1];
    expect(String(vectorUrl)).toContain('/api/kb/search/vector');
    const vectorBody = JSON.parse(vectorInit.body);
    expect(vectorBody.patient_8d).toEqual({ d1_ddr_rs: 0.85 });
    expect(vectorBody.candidate_drugs).toEqual(['Olaparib']);

    expect(result.trials[0]).toMatchObject({
      nct_id: 'NCT05000001',
      match_score: 0.82,
      base_dot: 0.77,
      orthogonal_subgate_dot: 0.05,
      sl_corroborated: true,
      fit_score: 0.91,
    });
  });
});

describe('saveTrialToWorkflow', () => {
  beforeEach(() => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify({ success: true }),
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('POSTs to /api/workflow/save with nct_id + status (not /trials/save or column)', async () => {
    await saveTrialToWorkflow(
      { trial_id: 'NCT05000001', title: 'Trial A' },
      { column: 'review_required' },
    );

    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = global.fetch.mock.calls[0];
    expect(String(url)).toContain('/api/workflow/save');
    expect(String(url)).not.toContain('/api/workflow/trials/save');
    expect(JSON.parse(init.body)).toEqual({
      trial: { trial_id: 'NCT05000001', nct_id: 'NCT05000001', title: 'Trial A' },
      status: 'review_required',
    });
  });
});

describe('AACR RAG + PGx + MTB helpers (Turn 3)', () => {
  beforeEach(() => {
    global.fetch = vi.fn();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('searchAacrEvidence returns FEATURE_NOT_MOUNTED without network when AACR RAG is unmounted', async () => {
    const out = await searchAacrEvidence({ query: 'HGSOC', collection: 'aacr_2026_units', top_k: 5 });
    expect(global.fetch).not.toHaveBeenCalled();
    expect(out.status).toBe('FEATURE_NOT_MOUNTED');
    expect(out.feature).toBe('aacr_rag/search');
    expect(out.results).toEqual([]);
  });

  it('searchEvidence surfaces FEATURE_NOT_MOUNTED when AACR RAG is unmounted', async () => {
    const out = await searchEvidence('BRCA1', { collection: 'crispro_sl_pathway_units_v1' });
    expect(global.fetch).not.toHaveBeenCalled();
    expect(out.status).toBe('FEATURE_NOT_MOUNTED');
    expect(out.items).toEqual([]);
  });

  it('apiPost keeps POST when init.method is undefined', async () => {
    global.fetch = vi.fn(async (_url, init) => ({
      ok: true,
      json: async () => ({}),
      text: async () => '{}',
    }));
    const { apiPost } = await import('./patientApi');
    await apiPost('/api/care/pharmacogene_detect', { drugs: [] }, { method: undefined });
    expect(global.fetch.mock.calls[0][1].method).toBe('POST');
  });

  it('screenPatientPharmacogenes POSTs /api/care/pharmacogene_detect', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      text: async () => JSON.stringify({
        status: 'ok',
        germline_variants_supplied: 1,
        drugs_screened: ['olaparib'],
        pgx_results: [],
        provenance: {},
      }),
    });
    await screenPatientPharmacogenes({
      patient_id: 'PT-0055',
      germline_variants: [{ gene: 'DPYD', variant: '*2A' }],
    }, ['olaparib']);
    expect(String(global.fetch.mock.calls[0][0])).toContain('/api/care/pharmacogene_detect');
  });

  it('submitTumorBoardDecision POSTs /api/patients/:id/tumor-board-decision', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: true,
      text: async () => JSON.stringify({
        status: 'recorded',
        decision: { decision_id: 'MTB-PT-0055-1', timestamp: '2026-01-01T00:00:00Z' },
        patient: {},
      }),
    });
    await submitTumorBoardDecision('PT-0055', {
      attending_physician: 'Dr. Test',
      selected_therapy: 'FOLFOX',
      rationale: 'RUO',
      consensus_status: 'APPROVED_RUO',
    });
    expect(String(global.fetch.mock.calls[0][0])).toContain('/api/patients/PT-0055/tumor-board-decision');
  });
});
