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

/** Match live e614 SL contract (germline + somatic, HGVS-aware). */
export function buildSlMutationsFromChart(chart) {
  const mutations = [];
  const germline = chart?.germline?.mutations || chart?.germline_variants || [];
  (Array.isArray(germline) ? germline : []).forEach((m) => {
    if (!m?.gene) return;
    mutations.push({
      gene: m.gene,
      hgvs_p: pickHgvsP(m),
      hgvs_c: pickHgvsC(m),
      consequence: m.variant_type || m.consequence || inferConsequence(pickHgvsP(m), pickHgvsC(m)),
      chrom: m.chrom || m.chromosome || null,
      pos: m.pos || m.position || null,
      ref: m.ref || null,
      alt: m.alt || null,
      build: m.build || 'GRCh38',
    });
  });
  const somatic = chart?.tumor_context?.somatic_mutations || [];
  (Array.isArray(somatic) ? somatic : []).forEach((m) => {
    if (!m?.gene) return;
    mutations.push({
      gene: m.gene,
      hgvs_p: pickHgvsP(m),
      hgvs_c: pickHgvsC(m),
      consequence: m.variant_type || m.consequence || inferConsequence(pickHgvsP(m), pickHgvsC(m)),
      chrom: m.chrom || m.chromosome || null,
      pos: m.pos || m.position || null,
      ref: m.ref || null,
      alt: m.alt || null,
      build: m.build || 'GRCh38',
    });
  });
  return mutations;
}

export function normalizeEssentialityRow(row) {
  if (!row || typeof row !== 'object') return null;
  const flags = row.flags || {};
  return {
    gene: row.gene ?? '—',
    origin: row.origin ?? flags.origin ?? '—',
    disruption_band: flags.evo2_disruption_band ?? row.disruption_band ?? '—',
    total_delta_nats: flags.evo2_delta_nats ?? row.total_delta_nats ?? row.essentiality_score ?? '—',
    selected_window_signed_delta:
      flags.evo2_selected_window_signed_delta ?? row.selected_window_signed_delta ?? '—',
    window_used: flags.evo2_window_used ?? row.evo2_window_used ?? row.window_used ?? '—',
    evo2_model: flags.evo2_model ?? row.evo2_model ?? '—',
    evo2_called: flags.evo2_called ?? row.evo2_called ?? '—',
  };
}