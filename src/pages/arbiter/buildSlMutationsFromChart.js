function inferConsequence(hgvsP, hgvsC, fallback = 'missense_variant') {
  const p = String(hgvsP || '').toLowerCase();
  const c = String(hgvsC || '').toLowerCase();
  if (p.includes('fs')) return 'frameshift_variant';
  if (p.includes('*')) return 'stop_gained';
  if (c.includes('del') || c.includes('dup') || c.includes('ins')) return 'frameshift_variant';
  return fallback;
}

function pickHgvsP(m) {
  return (
    m?.protein_change
    || m?.hgvs_p
    || (typeof m?.variant === 'string' && m.variant.startsWith('p.') ? m.variant : null)
    || null
  );
}

function pickHgvsC(m) {
  return (typeof m?.variant === 'string' && m.variant.startsWith('c.') ? m.variant : null) || (m?.hgvs_c || null);
}

/**
 * Receipt-backed GRCh38 alleles for AK (ayesha_11_17_25 + MOAT dossier).
 * Applied only when the chart row is missing chrom/pos/ref/alt — never invents a 4th gene.
 */
export const AK_GRCH38_ALLELES = {
  MBD4: { chrom: '3', pos: 129433949, ref: 'AT', alt: 'A', build: 'GRCh38' },
  TP53: { chrom: '17', pos: 7675088, ref: 'C', alt: 'T', build: 'GRCh38' },
  PDGFRA: { chrom: '4', pos: 54280422, ref: 'T', alt: 'C', build: 'GRCh38' },
};

function overlayAkAllele(row) {
  const allele = AK_GRCH38_ALLELES[String(row.gene || '').toUpperCase()];
  if (!allele) return row;
  return {
    ...row,
    chrom: row.chrom || allele.chrom,
    pos: row.pos || allele.pos,
    ref: row.ref || allele.ref,
    alt: row.alt || allele.alt,
    build: row.build || allele.build,
  };
}

function pushMutation(mutations, seen, m) {
  if (!m?.gene) return;
  const gene = String(m.gene).toUpperCase();
  const hgvs_p = pickHgvsP(m);
  const hgvs_c = pickHgvsC(m);
  const key = `${gene}|${hgvs_p || ''}|${hgvs_c || ''}`;
  if (seen.has(key) || seen.has(gene)) return;
  seen.add(key);
  seen.add(gene);
  mutations.push(overlayAkAllele({
    gene,
    hgvs_p,
    hgvs_c,
    consequence: m.variant_type || m.consequence || inferConsequence(hgvs_p, hgvs_c),
    chrom: m.chrom || m.chromosome || null,
    pos: m.pos || m.position || null,
    ref: m.ref || null,
    alt: m.alt || null,
    build: m.build || 'GRCh38',
  }));
}

/** Match live e614 SL contract (germline + somatic, HGVS-aware, 3 AK alleles). */
export function buildSlMutationsFromChart(chart) {
  const mutations = [];
  const seen = new Set();
  const germline = chart?.germline?.mutations || chart?.germline_variants || [];
  (Array.isArray(germline) ? germline : []).forEach((m) => pushMutation(mutations, seen, m));
  const somatic = chart?.tumor_context?.somatic_mutations || [];
  (Array.isArray(somatic) ? somatic : []).forEach((m) => pushMutation(mutations, seen, m));
  return mutations;
}

export function normalizeEssentialityRow(row) {
  if (!row || typeof row !== 'object') return null;
  const flags = row.flags || {};
  const total = flags.evo2_delta_nats ?? row.total_delta_nats ?? row.essentiality_score ?? null;
  const signed = flags.evo2_selected_window_signed_delta ?? row.selected_window_signed_delta ?? null;
  const windowUsed = flags.evo2_window_used ?? row.evo2_window_used ?? row.window_used ?? null;
  return {
    gene: row.gene ?? '—',
    origin: row.origin ?? flags.origin ?? '—',
    disruption_band: flags.evo2_disruption_band ?? row.disruption_band ?? '—',
    total_delta_nats: total ?? '—',
    selected_window_signed_delta: signed ?? '—',
    window_used: windowUsed ?? '—',
    evo2_model: flags.evo2_model ?? row.evo2_model ?? '—',
    evo2_called: flags.evo2_called ?? row.evo2_called ?? '—',
    calibration_status:
      flags.calibration_status
      ?? flags.evo2_calibration_status
      ?? row.calibration_status
      ?? (flags.evo2_calibrated_disruption != null
        ? `calibrated_disruption=${flags.evo2_calibrated_disruption}`
        : (flags.evo2_disruption_band || row.disruption_band || '—')),
  };
}

/** window * max(0, -selected_window_signed_delta) == total_delta_nats */
export function evo2MathInvariant(row) {
  const windowUsed = Number(row?.window_used);
  const signed = Number(row?.selected_window_signed_delta);
  const total = Number(row?.total_delta_nats);
  if (![windowUsed, signed, total].every(Number.isFinite)) {
    return { ok: false, expected: null, actual: Number.isFinite(total) ? total : null, reason: 'NON_NUMERIC' };
  }
  const expected = windowUsed * Math.max(0, -signed);
  const delta = Math.abs(expected - total);
  const ok = delta <= 1e-6 || delta / Math.max(1, Math.abs(total)) <= 1e-4;
  return { ok, expected, actual: total, reason: ok ? 'PASS' : 'MISMATCH' };
}
