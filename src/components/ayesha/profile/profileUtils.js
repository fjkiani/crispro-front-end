/**
 * profileUtils.js — Pure utility functions for Phase1Profile
 *
 * Extracted from the monolith to keep the orchestrator lean.
 * All functions are pure (no hooks, no side effects).
 */
import { SIGNAL_DEFINITIONS } from '../../../constants/kill-chain/signalDefinitions';
import { getSyntheticLethalityDirective, getSyntheticLethalitySignal } from '../../../utils/ayesha/syntheticLethalitySignals';
import { formatBiomarkerInputLabels } from '../../../lib/formatBiomarkerInputLabel';

// ── Signal → test slug mapping ──────────────────────────────────────────────
export const SIGNAL_TEST_SLUG = {
    REPAIR_SHIFT: 'hr_proficiency',
    CTDNA_MRD: 'ctdna_mrd',
    SLC31A1_LOSS: 'rnaseq_expression',
    SLFN11_PRIOR: 'slfn11_methylation',
};

// ── Histology display map ───────────────────────────────────────────────────
const HISTOLOGY_DISPLAY = {
    high_grade_serous_carcinoma: 'High-Grade Serous Carcinoma',
    low_grade_serous_carcinoma: 'Low-Grade Serous Carcinoma',
    endometrioid_carcinoma: 'Endometrioid Carcinoma',
    clear_cell_carcinoma: 'Clear Cell Carcinoma',
    mucinous_carcinoma: 'Mucinous Carcinoma',
};

export function formatHistology(raw) {
    if (!raw) return '';
    return HISTOLOGY_DISPLAY[raw] || raw.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

// ── Translate unlocks to plain language ──────────────────────────────────────
const UNLOCK_TRANSLATIONS = {
    'CA125_RISING temporal signal': 'CA-125 trend tracking',
    'HRD_SHIFT signal': 'HRD status tracking',
    'HRD_BASELINE signal': 'HRD baseline measurement',
    'CTDNA_MRD signal': 'Circulating tumor DNA monitoring',
    'REPAIR_SHIFT signal': 'DNA repair capacity tracking',
    'SLC31A1_LOSS signal': 'Platinum transporter expression',
    'SLFN11_PRIOR signal': 'Topoisomerase inhibitor sensitivity',
};

export function translateUnlocks(raw) {
    if (!raw) return raw;
    let result = raw;
    Object.entries(UNLOCK_TRANSLATIONS).forEach(([key, value]) => {
        result = result.replace(key, value);
    });
    // Replace remaining ALL_CAPS_SNAKE patterns
    result = result.replace(/([A-Z]{2,}_[A-Z_]+)/g, match =>
        match.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
    );
    return result;
}

// ── Arsenal count helper ────────────────────────────────────────────────────
export function computeArsenalCounts(drugs) {
    if (!drugs?.length) return { total: 0, approved: 0, repurposed: 0 };
    return {
        total: drugs.length,
        approved: drugs.filter(d => d.regulatory_status === 'FDA Approved').length,
        repurposed: drugs.filter(d => d.regulatory_status !== 'FDA Approved').length,
    };
}

// ── Missing fields calculator ───────────────────────────────────────────────
export function computeMissingFields(profile) {
    return getMissingTests(profile).map((t) => t.name);
}

/** Canonical missing-test list for Snapshot, Weekly loop, Intel gaps, Next move (single cardinality). */
export function getMissingTests(profile) {
    if (!profile) return [];
    const tc = profile.tumor_context || {};
    const germline = profile.germline || {};
    const missing = [];

    const hasNGS = !!tc.somatic_mutations?.some((m) => m.genomic_coordinate_hg38);
    const hasCA125 = !!profile.ca125_value || !!profile.ca125_baseline
        || (Array.isArray(profile.ca125_history) && profile.ca125_history.length > 0)
        || !!profile.labs?.ca125_value;
    const hasHRD = tc.hrd_score != null && tc.hrd_score !== '';
    const hasTMB = tc.tmb != null || tc.biomarkers?.tmb != null;
    const hasGermlinePanel = Array.isArray(germline.mutations) && germline.mutations.length > 0;

    if (!hasNGS) {
        missing.push({
            name: 'Tumor NGS',
            urgency: 'high',
            unlocks: [
                'Drug Efficacy Predictions (S/P/E)',
                'Resistance Analysis',
                'Clinical Trial Matching',
                'Synthetic Lethality Discovery',
            ],
            value: 'Unlocks personalized drug rankings and trial matching based on your specific mutations',
        });
    }
    if (!hasCA125) {
        missing.push({
            name: 'CA-125',
            urgency: 'medium',
            unlocks: ['Disease Monitoring', 'Response Tracking', 'Progression Alerts'],
            value: 'Enables automated tracking of treatment response and disease burden',
        });
    }
    if (!hasHRD) {
        missing.push({
            name: 'HRD Test',
            urgency: 'high',
            unlocks: ['PARP eligibility context', 'Platinum response stratification'],
            value: 'Homologous recombination deficiency score for DDR-directed therapy context',
        });
    }
    if (!hasTMB) {
        missing.push({
            name: 'TMB',
            urgency: 'medium',
            unlocks: ['Immunotherapy context', 'IO harm-prevention gates'],
            value: 'Tumor mutational burden for immune checkpoint context',
        });
    }
    if (!hasGermlinePanel) {
        missing.push({
            name: 'Germline Panel',
            urgency: 'medium',
            unlocks: ['Heredity risk', 'PARP / DDR genotype context'],
            value: 'Confirms inherited cancer risk variants (e.g. MBD4, BRCA)',
        });
    }
    return missing;
}

export function formatResistanceRadarState(resistance) {
    const triggered = resistance?.alert_triggered === true;
    return {
        status: triggered ? 'CRITICAL' : 'LOW',
        color: triggered ? 'error' : 'success',
        evidenceText: triggered
            ? (resistance.message || 'Resistance signal detected')
            : (resistance?.status_message || resistance?.summary || 'No overt resistance signal'),
        inputsUsed: resistance?.provenance
            ? `Resistance API (${resistance.provenance.engine || 'live'})`
            : 'Kill-chain / resistance bundle',
    };
}

export function deriveWeeklyDetectStep(resistance) {
    const radar = formatResistanceRadarState(resistance);
    if (!resistance) {
        return {
            status: 'pending',
            label: 'Loading resistance signals…',
            detail: 'Kill-chain and ctDNA resistance state pending.',
            link: '/ayesha/journey/resistance',
        };
    }
    if (resistance.alert_triggered) {
        return {
            status: 'action',
            label: radar.evidenceText,
            detail: radar.inputsUsed,
            link: '/ayesha/journey/resistance',
        };
    }
    return {
        status: 'complete',
        label: radar.evidenceText,
        detail: radar.inputsUsed,
        link: '/ayesha/journey/resistance',
    };
}

export function formatCa125RadarState({ ca125, profile }) {
    const count = Array.isArray(profile?.ca125_history) ? profile.ca125_history.length : 0;
    const hasSeries = count > 0;
    const burden = hasSeries && ca125?.burden_class ? ca125.burden_class : 'NEEDS DATA';
    const color = !hasSeries
        ? 'default'
        : burden === 'EXTENSIVE'
            ? 'error'
            : burden === 'SIGNIFICANT'
                ? 'warning'
                : 'success';
    return {
        status: burden,
        color,
        evidenceText: hasSeries && ca125?.forecast
            ? `Doubling Time: ${ca125.doubling_time || 'N/A'}`
            : 'Insufficient kinetic data',
        inputsUsed: `CA-125 Series (${count} pts)`,
    };
}

export function formatImmuneRadarState({ io, profile }) {
    const bio = profile?.tumor_context?.biomarkers || {};
    const pdL1Cps = bio.pd_l1_cps ?? bio.PD_L1_CPS;
    const pdL1Positive = bio.pd_l1_status === 'POSITIVE'
        || (pdL1Cps != null && Number(pdL1Cps) >= 1);
    const mmr = bio.mmr_status || bio.MMR;
    const markerParts = [];
    if (pdL1Positive) markerParts.push(`PD-L1+ (CPS ${pdL1Cps ?? '—'})`);
    if (mmr) markerParts.push(`MMR ${mmr}`);
    if (bio.tmb) markerParts.push(`TMB ${bio.tmb}`);

    const hasMarkers = markerParts.length > 0;
    const hot = io?.eligible === true || pdL1Positive;

    return {
        status: hot ? 'HOT' : (hasMarkers ? 'WARM' : 'COLD'),
        color: hot ? 'success' : (hasMarkers ? 'warning' : 'default'),
        evidenceText: hot
            ? 'Immunotherapy eligible (IO bundle)'
            : (hasMarkers ? markerParts.join(' · ') : 'Low immune markers on chart'),
        inputsUsed: hasMarkers ? markerParts.join(' · ') : 'Awaiting IHC / NGS immune context',
        evidenceLevel: bio.tmb ? 'L2' : 'L1',
    };
}

export function formatSlRadarInputs(slResult) {
    if (!slResult || typeof slResult !== 'object') return 'SL bundle pending';
    const genes = slResult.disrupted_genes
        || slResult.top_disrupted_genes
        || slResult.evo2_sequence_disruption?.genes
        || [];
    const geneList = Array.isArray(genes) ? genes.map((g) => (typeof g === 'string' ? g : g?.gene)).filter(Boolean) : [];
    const chunks = [];
    if (slResult.detection_method) chunks.push(String(slResult.detection_method));
    if (slResult.disruption_band) chunks.push(`band ${slResult.disruption_band}`);
    if (geneList.length) chunks.push(geneList.slice(0, 4).join(', '));
    if (chunks.length) return chunks.join(' · ');
    if (slResult.provenance?.engine) return `Live SL (${slResult.provenance.engine})`;
    return 'Live synthetic lethality bundle';
}

// ── Format biomarker chips ─────────────────────────────────────────────────
const CHIP_PRIORITY = {
    'BRCA1': 1, 'BRCA2': 1, 'HRD': 1,
    'TP53': 2, 'MBD4': 2,
    'TMB': 3, 'PD-L1': 3, 'MSI': 3,
};

export function formatBiomarkerChips(biomarkerChips = []) {
    return biomarkerChips
        .map(chip => ({
            ...chip,
            priority: CHIP_PRIORITY[chip.gene || chip.label?.split(' ')[0]] || 99,
        }))
        .sort((a, b) => a.priority - b.priority);
}

// ── Build signal dots ───────────────────────────────────────────────────────
export function buildSignalDots(signals) {
    if (!signals) return [];
    return Object.entries(signals).map(([id, val]) => ({ id, state: val?.state || 'NO_DATA' }));
}

// ── Build signal rows for engine lights ─────────────────────────────────────
export function buildSignalRows(signals) {
    if (!signals) return [];
    return Object.entries(SIGNAL_DEFINITIONS).map(([id, def]) => {
        const sig = signals[id];
        return {
            id,
            name: def.name || id,
            shortName: def.shortName || def.name || id,
            state: sig?.state || 'NO_DATA',
            fired: sig?.fired || false,
            detail: sig?.detail || null,
            testSlug: SIGNAL_TEST_SLUG[id] || null,
        };
    });
}

// ── Split actions into clinical / data ──────────────────────────────────────
export function splitActions(actions) {
    if (!actions?.length) return { clinical: [], data: [] };
    const clinical = [];
    const data = [];
    actions.forEach(a => {
        const mapped = {
            ...a,
            unlocks: translateUnlocks(a.unlocks),
        };
        if (a.type === 'clinical' || a.label?.includes('Refer') || a.label?.includes('Consult')) {
            clinical.push(mapped);
        } else {
            data.push(mapped);
        }
    });
    return { clinical, data };
}

// ── Build journey cards ─────────────────────────────────────────────────────
export function buildJourneyCards(summary, { arsenalCounts, therapyDrugCount = 0 } = {}) {
    const rankedCount = therapyDrugCount > 0 ? therapyDrugCount : (arsenalCounts?.total || 0);
    return [
        {
            key: 'tests',
            icon: '🧪',
            title: 'Tests & Gaps',
            desc: `${summary?.covered_genes || 0} of ${summary?.total_genes || 26} genes covered`,
            route: '/ayesha/journey/tests',
            cta: 'View tests',
        },
        {
            key: 'monitoring',
            icon: '📡',
            title: 'Monitoring',
            desc: summary?.state_estimate === 'RESISTANCE_DETECTED'
                ? 'Resistance signal detected'
                : `${summary?.active_signals || 0} active signal(s)`,
            route: '/ayesha/journey/monitoring',
            cta: 'View signals',
        },
        {
            key: 'treatment',
            icon: '💊',
            title: 'Treatment Fit',
            desc: `${rankedCount} drug candidates ranked`,
            route: '/ayesha/journey/treatment',
            cta: 'View rankings',
        },
        {
            key: 'trials',
            icon: '🏥',
            title: 'Clinical Trials',
            desc: 'Pathway-aligned trial matching',
            route: '/ayesha/trials-full',
            cta: 'Search trials',
        },
        {
            key: 'resistance',
            icon: '🛡️',
            title: 'Resistance',
            desc: `${summary?.covered_genes || 0}/${summary?.total_genes || 26} gene coverage`,
            route: '/ayesha/journey/resistance',
            cta: 'View resistance',
        },
    ];
}

// ── Compute signal counts ───────────────────────────────────────────────────
export function computeSignalCounts(signals) {
    if (!signals) return { total: 0, active: 0, clear: 0, noData: 0 };
    const dots = buildSignalDots(signals);
    return {
        total: dots.length,
        active: dots.filter(d => d.state === 'FIRED' || d.state === 'MONITORING').length,
        clear: dots.filter(d => d.state === 'CLEAR').length,
        noData: dots.filter(d => d.state === 'NO_DATA').length,
    };
}

// ── Format timestamp ────────────────────────────────────────────────────────
export function formatTimestamp(ts) {
    if (!ts) return '';
    try {
        return new Date(ts).toLocaleDateString('en-US', {
            month: 'short', day: 'numeric', year: 'numeric',
        });
    } catch { return ''; }
}

// ── Synthetic lethality from merged therapy-fit bundle (single SL signal) ───
/** Maps bundle.synthetic_lethality / levels.L1.synthetic_lethality → ThreatRadar + getPrimaryDirective shape. */
export function normalizeTherapyBundleSyntheticLethality(bundle) {
    if (!bundle || typeof bundle !== 'object') return null;
    const sl =
        bundle.synthetic_lethality ||
        bundle.levels?.L1?.synthetic_lethality ||
        bundle.levels?.l1?.synthetic_lethality ||
        null;
    if (!sl || typeof sl !== 'object') return null;
    const disruptedGenes = sl.disrupted_genes || sl.top_disrupted_genes
        || sl.evo2_sequence_disruption?.genes || [];
    const hasDisruptedGenes = Array.isArray(disruptedGenes) && disruptedGenes.length > 0;
    const detected =
        sl.synthetic_lethality_detected === true ||
        sl.synthetic_lethality_detected === 'true' ||
        sl.detected === true ||
        hasDisruptedGenes ||
        (sl.evo2_sequence_disruption && typeof sl.evo2_sequence_disruption === 'object'
            && Object.keys(sl.evo2_sequence_disruption).length > 0);
    const desc =
        sl.double_hit_description ||
        sl.description ||
        sl.summary ||
        (Array.isArray(sl.rationale) ? sl.rationale[0] : sl.rationale) ||
        undefined;
    return {
        synthetic_lethality_detected: !!detected,
        ...(desc ? { double_hit_description: desc } : {}),
        signal_state: getSyntheticLethalitySignal(sl).state,
        provenance: sl.provenance,
        essential_pathways: Array.isArray(sl.essential_pathways) ? sl.essential_pathways : [],
        recommended_drugs: Array.isArray(sl.recommended_drugs) ? sl.recommended_drugs : [],
        display_recommendations: Array.isArray(sl.display_recommendations) ? sl.display_recommendations : [],
        detection_method: sl.detection_method,
        disruption_band: sl.disruption_band,
        disrupted_genes: hasDisruptedGenes ? disruptedGenes : [],
        evo2_sequence_disruption: sl.evo2_sequence_disruption,
    };
}

// ── Primary Directive Logic ─────────────────────────────────────────────────
export function getPrimaryDirective(slResult, resistanceAlert, trialCount, socRecommendation, profile) {
    // 1. Resistance detected → highest priority
    if (resistanceAlert?.alert_triggered) {
        return {
            headline: 'RESISTANCE DETECTED',
            subheadline: resistanceAlert.message || 'Treatment resistance signal detected',
            reasoning: [
                'Genomic or kinetic resistance signal detected',
                'Immediate regimen re-evaluation recommended',
                'Trial re-ranking triggered',
            ],
            receipts: {
                level: 'L3',
                inputs: resistanceAlert?.sources || ['Resistance signal data'],
                missing: [],
            },
            actionLabel: 'VIEW RESISTANCE LAB',
            actionRoute: '/ayesha/journey/resistance',
            color: 'error',
        };
    }

    // 2. Synthetic lethality detected
    if (slResult?.synthetic_lethality_detected) {
        const slReasoning = [
            'Double-hit pattern detected in tumor genome',
            'Pathway-level drug optimization available',
        ];
        if (!/parp|olaparib/i.test(slResult.suggested_therapy || slResult.recommended_drug || '')) {
            slReasoning.splice(1, 0, 'Targeted agent mapping available from live SL bundle');
        } else {
            slReasoning.splice(1, 0, 'Confirm PARP eligibility against parp_falsification_gate before acting');
        }
        return {
            headline: 'EXPLOIT SYNTHETIC LETHALITY',
            subheadline: slResult.double_hit_description || 'Mechanistic vulnerability detected',
            reasoning: slReasoning,
            receipts: {
                level: 'L3',
                inputs: slResult?.provenance?.inputs || ['SL detection pipeline'],
                missing: [],
            },
            actionLabel: 'VIEW DIGITAL TWIN',
            actionRoute: '/ayesha-digital-twin',
            color: 'secondary',
        };
    }

    const slDirective = getSyntheticLethalityDirective(slResult);
    if (slDirective) {
        return slDirective;
    }

    // 3. SOC available
    if (socRecommendation) {
        return {
            headline: 'FOLLOW STANDARD OF CARE',
            subheadline: socRecommendation.regimen || 'NCCN-aligned first-line therapy',
            reasoning: [
                'Standard of care regimen identified',
                `Evidence level: ${socRecommendation.evidence_level || 'Category 1'}`,
                trialCount > 0 ? `${trialCount} clinical trial alternatives available` : 'No clinical trials matched',
            ],
            receipts: {
                level: 'L1',
                inputs: formatBiomarkerInputLabels([
                    ...(profile?.tumor_context?.stage ? ['STAGE'] : []),
                    ...(profile?.tumor_context?.histology ? ['HISTOLOGY'] : []),
                    ...(profile?.tumor_context?.biomarkers ? Object.keys(profile.tumor_context.biomarkers) : []),
                ]),
                missing: profile?.tumor_context?.hrd_score ? [] : ['HRD Score'],
            },
            actionLabel: 'VIEW THERAPY FIT',
            actionRoute: '/ayesha/therapy-fit',
            color: 'primary',
        };
    }

    // 4. Default
    return {
        headline: 'COMPLETE DATA COLLECTION',
        subheadline: 'Additional tests needed for treatment ranking',
        reasoning: [
            'Insufficient data for confident treatment recommendation',
            'Key biomarkers missing for pathway analysis',
        ],
        receipts: {
            level: 'L0',
            inputs: ['Clinical History'],
            missing: ['NGS Panel', 'HRD Score', 'TMB'],
        },
        actionLabel: 'VIEW TESTS',
        actionRoute: '/ayesha/journey/tests',
        color: 'default',
    };
}

// ── State label map ─────────────────────────────────────────────────────────
export const STATE_LABELS = {
    BASELINE: 'Baseline — Monitoring',
    MONITORING: 'Monitoring — Watching',
    RESISTANCE_DETECTED: 'Resistance Detected',
};
