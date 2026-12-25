/**
 * Evo2GatesSensitivityCard
 *
 * Displays PARP inhibitor sensitivity probability from the Evo2+Gates model.
 * Validated: TCGA-OV cohort | HR 0.69 | +20.1 months OS
 *
 * Props: { evo2Prediction } — from simulation result or bundle response
 */
import React from 'react';
import {
    Box,
    Typography,
    Chip,
    LinearProgress,
    Tooltip,
} from '@mui/material';
import { Verified, Science, InfoOutlined } from '@mui/icons-material';

const SCENARIO_COLOR = {
    A_HIGH: { bar: '#2e7d32', chip: 'success', label: 'HIGH SENSITIVITY' },
    C_PHENOCOPY: { bar: '#f57c00', chip: 'warning', label: 'MODERATE SENSITIVITY' },
    B_LOW: { bar: '#e65100', chip: 'warning', label: 'MARGINAL — CAUTION' },
    D_RESISTANT: { bar: '#c62828', chip: 'error', label: 'LOW — LIKELY RESISTANT' },
};

const DRIVER_LABELS = {
    BRCA1_MUTANT: 'BRCA1 Mutant',
    BRCA2_MUTANT: 'BRCA2 Mutant',
    BRCA_WT: 'BRCA Wild-Type',
    HRD_HIGH: 'HRD-High (≥42)',
    HRD_LOW: 'HRD-Low (<42)',
};

const Evo2GatesSensitivityCard = ({ evo2Prediction }) => {
    if (!evo2Prediction || typeof evo2Prediction !== 'object') {
        return (
            <Box sx={{ p: 2, borderRadius: 2, border: '1px dashed', borderColor: 'divider' }}>
                <Typography variant="body2" color="text.secondary">
                    PARP sensitivity (Evo2+Gates): <strong>DATA_UNAVAILABLE</strong> — run biomarker / therapy-fit bundle for live scores.
                </Typography>
            </Box>
        );
    }
    const data = evo2Prediction;
    const score = data.sensitivity_score ?? 0;
    const pct = Math.round(score * 100);
    const scenarioCode = data.scenario_code || 'D_RESISTANT';
    const colors = SCENARIO_COLOR[scenarioCode] || SCENARIO_COLOR.D_RESISTANT;
    const ref = data.survival_reference || {};

    return (
        <Box
            sx={{
                bgcolor: '#0f1722',
                border: `1px solid ${colors.bar}40`,
                borderRadius: 2,
                p: 2.5,
                mb: 2,
            }}
        >
            {/* Header */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                <Science sx={{ color: colors.bar, fontSize: 20 }} />
                <Typography
                    variant="overline"
                    sx={{ color: '#a0aec0', letterSpacing: 2, fontSize: '0.7rem' }}
                >
                    PARP Sensitivity Score
                </Typography>
                <Tooltip title="Evo2+Gates model. Validated on TCGA-OV cohort. Research Use Only.">
                    <InfoOutlined sx={{ fontSize: 14, color: '#4a5568', ml: 'auto', cursor: 'help' }} />
                </Tooltip>
            </Box>

            {/* Score Bar */}
            <Box sx={{ mb: 1.5 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                    <Typography
                        variant="h4"
                        sx={{ fontWeight: 800, color: colors.bar, fontFamily: 'monospace' }}
                    >
                        {(score).toFixed(2)}
                    </Typography>
                    <Chip
                        label={colors.label}
                        size="small"
                        color={colors.chip}
                        sx={{ fontWeight: 700, letterSpacing: 0.5, alignSelf: 'center' }}
                    />
                </Box>
                <LinearProgress
                    variant="determinate"
                    value={pct}
                    sx={{
                        height: 8,
                        borderRadius: 4,
                        bgcolor: '#1a202c',
                        '& .MuiLinearProgress-bar': {
                            bgcolor: colors.bar,
                            borderRadius: 4,
                        },
                    }}
                />
            </Box>

            {/* Scenario */}
            <Typography
                variant="subtitle2"
                sx={{ color: '#e2e8f0', fontWeight: 700, mb: 1 }}
            >
                {data.scenario}
            </Typography>

            {/* Driver chips */}
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mb: 1.5 }}>
                {(data.drivers || []).map((d) => (
                    <Chip
                        key={d}
                        label={DRIVER_LABELS[d] || d}
                        size="small"
                        variant="outlined"
                        sx={{
                            borderColor: '#4a5568',
                            color: '#a0aec0',
                            fontSize: '0.7rem',
                        }}
                    />
                ))}
            </Box>

            {/* Reasoning */}
            <Typography
                variant="caption"
                sx={{ color: '#718096', display: 'block', lineHeight: 1.6, mb: 2 }}
            >
                {data.reasoning}
            </Typography>

            {/* Survival validation badge */}
            {ref.hr && (
                <Box
                    sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1,
                        bgcolor: '#1a2535',
                        border: '1px solid #2d3748',
                        borderRadius: 1,
                        px: 1.5,
                        py: 1,
                    }}
                >
                    <Verified sx={{ fontSize: 14, color: '#4fd1c5' }} />
                    <Typography
                        variant="caption"
                        sx={{ color: '#4fd1c5', fontFamily: 'monospace', fontWeight: 600 }}
                    >
                        HR {ref.hr} | +{ref.os_benefit_months} months OS | {ref.cohort}
                    </Typography>
                    <Typography
                        variant="caption"
                        sx={{ color: '#4a5568', ml: 'auto' }}
                    >
                        RUO
                    </Typography>
                </Box>
            )}

            {/* Clinical action */}
            {data.clinical_action && (
                <Typography
                    variant="caption"
                    sx={{
                        display: 'block',
                        mt: 1.5,
                        color: colors.bar,
                        fontWeight: 600,
                        fontSize: '0.72rem',
                    }}
                >
                    → {data.clinical_action}
                </Typography>
            )}
        </Box>
    );
};

export default Evo2GatesSensitivityCard;
