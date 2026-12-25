/**
 * ThreatRadarSection — 4 ZetaSignalCards in a grid
 *
 * Extracted from Phase1Profile.jsx monolith.
 */
import React from 'react';
import { Box, Typography, Grid, CircularProgress } from '@mui/material';
import { Biotech as SLIcon, ShowChart as VelocityIcon, LocalFireDepartment as IOIcon, Shield as ResistanceIcon } from '@mui/icons-material';
import { ZetaSignalCard } from '../../../pages/ayesha/ZetaDashboardComponents';
import { getSyntheticLethalitySignal } from '../../../utils/ayesha/syntheticLethalitySignals';
import {
    formatCa125RadarState,
    formatImmuneRadarState,
    formatResistanceRadarState,
    formatSlRadarInputs,
} from './profileUtils';

export default function ThreatRadarSection({ careLoading, slResult, ca125, io, resistance, profile, navigate }) {
    const slSignal = getSyntheticLethalitySignal(slResult);
    const ca125Radar = formatCa125RadarState({ ca125, profile });
    const immuneRadar = formatImmuneRadarState({ io, profile });
    const resistanceRadar = formatResistanceRadarState(resistance);

    return (
        <Box sx={{ mt: 3, mb: 3 }}>
            <Typography
                variant="overline"
                sx={{
                    fontWeight: 900, color: 'var(--zeta-slate)',
                    letterSpacing: 2, mb: 1.5, display: 'block', fontSize: '0.7rem',
                }}
            >
                THREAT RADAR
            </Typography>

            {careLoading ? (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 4, justifyContent: 'center' }}>
                    <CircularProgress size={24} sx={{ color: 'var(--zeta-indigo)' }} />
                    <Typography variant="body2" color="text.secondary">Loading intelligence…</Typography>
                </Box>
            ) : (
                <Grid container spacing={2}>
                    <Grid item xs={12} md={3}>
                        <ZetaSignalCard
                            title="Synthetic Lethality"
                            icon={<SLIcon fontSize="small" />}
                            status={slSignal.status}
                            color={slSignal.color}
                            evidenceLevel={slSignal.evidenceLevel}
                            evidenceText={slSignal.text}
                            inputsUsed={formatSlRadarInputs(slResult)}
                            actionLabel="Digital Twin"
                            onAction={() => navigate('/ayesha-digital-twin')}
                        />
                    </Grid>
                    <Grid item xs={12} md={3}>
                        <ZetaSignalCard
                            title="Tumor Velocity"
                            icon={<VelocityIcon fontSize="small" />}
                            status={ca125Radar.status}
                            color={ca125Radar.color}
                            evidenceLevel="L2"
                            evidenceText={ca125Radar.evidenceText}
                            inputsUsed={ca125Radar.inputsUsed}
                            actionLabel="View Kinetics"
                            onAction={() => navigate('/ayesha/journey/monitoring')}
                        />
                    </Grid>
                    <Grid item xs={12} md={3}>
                        <ZetaSignalCard
                            title="Immune Profile"
                            icon={<IOIcon fontSize="small" />}
                            status={immuneRadar.status}
                            color={immuneRadar.color}
                            evidenceLevel={immuneRadar.evidenceLevel}
                            evidenceText={immuneRadar.evidenceText}
                            inputsUsed={immuneRadar.inputsUsed}
                            actionLabel="Therapy Fit"
                            onAction={() => navigate('/ayesha/therapy-fit')}
                        />
                    </Grid>
                    <Grid item xs={12} md={3}>
                        <ZetaSignalCard
                            title="Resistance"
                            icon={<ResistanceIcon fontSize="small" />}
                            status={resistanceRadar.status}
                            color={resistanceRadar.color}
                            evidenceLevel={resistance?.ctdna_trend ? 'L3' : 'L2'}
                            evidenceText={resistanceRadar.evidenceText}
                            inputsUsed={resistanceRadar.inputsUsed}
                            actionLabel="Resistance Lab"
                            onAction={() => navigate('/ayesha/journey/resistance')}
                        />
                    </Grid>
                </Grid>
            )}
        </Box>
    );
}