/**
 * SnapshotHeader — White-mode patient identity + engine lights + completeness
 *
 * Extracted from Phase1Profile.jsx monolith.
 * Includes UX fix: amber "Needs Data" instead of grey "No Data".
 */
import React from 'react';
import { Box, Paper, Typography, Chip, Divider, LinearProgress } from '@mui/material';
import { styled } from '@mui/material/styles';
import { formatHistology, formatTimestamp, STATE_LABELS } from './profileUtils';

// ── Styled container ────────────────────────────────────────────────────────
const HeaderPaper = styled(Paper)(({ theme }) => ({
    background: '#ffffff',
    color: theme.palette.text.primary,
    padding: theme.spacing(3, 4),
    marginBottom: theme.spacing(3),
    borderRadius: '16px',
    borderLeft: '4px solid #0d9488',
    boxShadow: '0 2px 12px rgba(0, 0, 0, 0.06), 0 0 0 1px rgba(0, 0, 0, 0.04)',
}));

function pickDisplayStage(editState, disease) {
    const a = String(editState?.stage || '').trim();
    const b = String(disease?.stage || '').trim();
    if (!a && !b) return '';
    if (a && b) return a.length >= b.length ? a : b;
    return a || b;
}

export default function SnapshotHeader({
    profile, disease, germline, editState, tumorContext,
    formattedChips, summary, missingFields, navigate,
}) {
    const displayStage = pickDisplayStage(editState, disease);
    const headerChips = (formattedChips || []).filter(
        (chip) => !String(chip.label || '').startsWith('Stage ')
            && !String(chip.label || '').startsWith('Germline:'),
    );
    const stateLabel = STATE_LABELS[summary?.state_estimate] || 'Baseline — Monitoring';

    return (
        <HeaderPaper elevation={0}>
            {/* Identity line */}
            <Typography variant="h4" sx={{ fontWeight: 800, letterSpacing: '-0.5px', mb: 0.5, color: 'text.primary' }}>
                Welcome back, {profile?.patient?.display_name || 'Patient'}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
                {formatHistology(disease?.histology) || 'Your personalized precision oncology dashboard'}
                {profile?.patient?.demographics?.age && ` · Age ${profile.patient.demographics.age}`}
                {disease?.primary_site && ` · ${disease.primary_site}`}
            </Typography>

            {/* Biomarker Chips — ALL shown, tightly packed */}
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 2.5 }}>
                {/* Stage */}
                {displayStage && (
                    <Chip
                        label={`Stage ${displayStage}`}
                        size="small"
                        sx={{ bgcolor: '#e0f2fe', color: '#0369a1', fontWeight: 600, border: '1px solid #bae6fd' }}
                    />
                )}
                {/* Germline */}
                {germline?.mutations?.[0]?.gene && (
                    <Chip
                        label={`Germline: Positive (${germline.mutations[0].gene})`}
                        size="small"
                        sx={{ bgcolor: '#fff7ed', color: '#c2410c', fontWeight: 600, border: '1px solid #fed7aa' }}
                    />
                )}
                {/* All biomarker chips from useAyeshaProfile */}
                {headerChips.map((chip, i) => (
                    <Chip
                        key={i}
                        label={chip.label}
                        size="small"
                        sx={{
                            bgcolor: chip.cssVar === '--signal-fired' ? '#fef2f2'
                                : chip.cssVar === '--signal-clear' ? '#f0fdf4'
                                    : chip.cssVar === '--signal-watching' ? '#fffbeb'
                                        : '#f8fafc',
                            color: chip.cssVar === '--signal-fired' ? '#b91c1c'
                                : chip.cssVar === '--signal-clear' ? '#15803d'
                                    : chip.cssVar === '--signal-watching' ? '#a16207'
                                        : '#475569',
                            border: `1px solid ${chip.cssVar === '--signal-fired' ? '#fecaca'
                                : chip.cssVar === '--signal-clear' ? '#bbf7d0'
                                    : chip.cssVar === '--signal-watching' ? '#fde68a'
                                        : '#e2e8f0'}`,
                        }}
                    />
                ))}
                {/* State badge */}
                <Chip
                    label={stateLabel}
                    size="small"
                    sx={{
                        bgcolor: summary?.state_estimate === 'RESISTANCE_DETECTED' ? '#fef2f2' : '#f0fdf4',
                        color: summary?.state_estimate === 'RESISTANCE_DETECTED' ? '#b91c1c' : '#15803d',
                        border: `1px solid ${summary?.state_estimate === 'RESISTANCE_DETECTED' ? '#fecaca' : '#bbf7d0'}`,
                        fontWeight: 600,
                    }}
                />
            </Box>

            <Divider sx={{ mb: 2 }} />

            {/* Completeness row */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                    <LinearProgress
                        variant="determinate"
                        value={(tumorContext?.completeness_score || 0) * 100}
                        sx={{
                            flex: 1, height: 6, borderRadius: 3,
                            bgcolor: '#f1f5f9',
                            '& .MuiLinearProgress-bar': { bgcolor: '#0d9488', borderRadius: 3 },
                        }}
                    />
                    <Typography variant="caption" sx={{ color: 'text.secondary', whiteSpace: 'nowrap', fontWeight: 500 }}>
                        {Math.round((tumorContext?.completeness_score || 0) * 100)}% data coverage
                    </Typography>
                </Box>
                {missingFields.length > 0 && (
                    <Typography variant="caption" sx={{ color: 'text.disabled' }}>
                        Missing: {missingFields.join(', ')}
                        {' · '}
                        <span
                            style={{ color: '#0d9488', textDecoration: 'underline', cursor: 'pointer' }}
                            onClick={() => navigate('/ayesha/journey/tests')}
                        >
                            View tests →
                        </span>
                    </Typography>
                )}
            </Box>

            {/* Timestamp */}
            {formatTimestamp(profile?.meta?.last_updated) && (
                <Typography variant="caption" sx={{ display: 'block', mt: 1, color: 'text.disabled', textAlign: 'right' }}>
                    Updated {formatTimestamp(profile?.meta?.last_updated)}
                </Typography>
            )}
        </HeaderPaper>
    );
}
