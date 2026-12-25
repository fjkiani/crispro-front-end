/**
 * IntelligenceSection — DDR Status + SOC Recommendation
 *
 * WeeklyStrategyLoop is rendered once on the profile page (above this block).
 */
import React from 'react';
import { Box, Typography, Grid, Paper, Alert, AlertTitle, CircularProgress } from '@mui/material';
import { DDRStatusCard } from '../../ddr';
import DDRRecommendationsPanel from '../../ddr/DDRRecommendationsPanel';
import SOCRecommendationCard from '../SOCRecommendationCard';
import { isParpTherapyBlocked } from '../../../lib/clinicalHoldDisplay';

function pickParpGate(therapyBundle) {
  if (!therapyBundle || typeof therapyBundle !== 'object') return null;
  return therapyBundle.parp_falsification_gate
    || therapyBundle?.levels?.L1?.parp_falsification_gate
    || therapyBundle?.levels?.l1?.parp_falsification_gate
    || null;
}

function pickBlacklist(therapyBundle) {
  if (!therapyBundle || typeof therapyBundle !== 'object') return [];
  return therapyBundle.blacklisted_drugs
    || therapyBundle?.levels?.L1?.blacklisted_drugs
    || therapyBundle?.levels?.l1?.blacklisted_drugs
    || [];
}

export default function IntelligenceSection({
    ddrLoading, ddrStatus, careData, therapyBundle, patientProfile,
}) {
    const parpGate = pickParpGate(therapyBundle);
    const blacklistedDrugs = pickBlacklist(therapyBundle);
    const parpBlock = isParpTherapyBlocked({
        parpGate,
        tumorContext: patientProfile?.tumor_context,
        ddrStatus,
    });
    const gateFalsified = parpGate?.falsified === true || String(parpGate?.status) === 'GENOTYPE_FALSIFIED';

    return (
        <Box sx={{ mb: 3 }}>
            <Typography
                variant="overline"
                sx={{
                    fontWeight: 900, color: 'var(--zeta-slate)',
                    letterSpacing: 2, mb: 1.5, display: 'block', fontSize: '0.7rem',
                }}
            >
                INTELLIGENCE
            </Typography>
            <Grid container spacing={3} sx={{ mb: 2 }}>
                {/* DDR Status */}
                <Grid item xs={12} md={6}>
                    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, height: '100%' }}>
                        <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                            🧬 DDR Status &amp; PARP Eligibility
                        </Typography>
                        {ddrLoading ? (
                            <Box display="flex" alignItems="center" gap={2}>
                                <CircularProgress size={20} />
                                <Typography variant="body2">Computing DDR status…</Typography>
                            </Box>
                        ) : gateFalsified || parpBlock.blocked ? (
                            <Alert severity="error" sx={{ fontSize: '0.85rem', mb: 1 }}>
                                <AlertTitle sx={{ fontWeight: 800 }}>PARP genotype gate: GENOTYPE_FALSIFIED</AlertTitle>
                                {parpGate?.reason || parpBlock.reason || 'PARP inhibitor recommendations are blocked for this genotype.'}
                            </Alert>
                        ) : ddrStatus ? (
                            <DDRStatusCard ddrStatus={ddrStatus} />
                        ) : (
                            <Alert severity="info" sx={{ fontSize: '0.8rem' }}>
                                DDR status requires genomic mutation data.
                            </Alert>
                        )}
                        {ddrStatus && !parpBlock.blocked && (
                            <Box sx={{ mt: 2 }}>
                                <DDRRecommendationsPanel
                                    ddrStatus={ddrStatus}
                                    parpFalsificationGate={parpGate}
                                    tumorContext={patientProfile?.tumor_context}
                                />
                            </Box>
                        )}
                    </Paper>
                </Grid>

                {/* SOC Recommendation */}
                {careData?.soc_recommendation && (
                    <Grid item xs={12} md={6}>
                        <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, height: '100%' }}>
                            <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                                💊 Standard of Care
                            </Typography>
                            <SOCRecommendationCard
                                {...careData.soc_recommendation}
                                blacklistedDrugs={blacklistedDrugs}
                                patientProfile={patientProfile}
                            />
                        </Paper>
                    </Grid>
                )}
            </Grid>
        </Box>
    );
}