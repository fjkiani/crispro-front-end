import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Stack, Typography } from '@mui/material';
import { fetchMansPreparedness } from '../../../lib/arbiterApi';
import {
  fetchPatientCa125History,
  fetchPatientMonitoringPlan,
  screenPatientPharmacogenes,
} from '../../../lib/patientApi';
import { acuteHoldPills } from '../deriveClinicalState';
import TumorBoardPgxPanel from '../../../components/tumor-board/TumorBoardPgxPanel';

const DATA_UNAVAILABLE = 'DATA_UNAVAILABLE';

export default function ArbiterTab1Acute({
  patientId,
  chart,
  clinicalState,
  onMansLoaded,
  onMansError,
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [ca125History, setCa125History] = useState(null);
  const [monitoringPlan, setMonitoringPlan] = useState(null);
  const [mans, setMans] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const [hist, plan, mansBody] = await Promise.all([
          fetchPatientCa125History(patientId),
          fetchPatientMonitoringPlan(chart),
          fetchMansPreparedness(patientId),
        ]);
        if (cancelled) return;
        setCa125History(hist);
        setMonitoringPlan(plan);
        setMans(mansBody);
        onMansLoaded?.(mansBody);
      } catch (e) {
        if (cancelled) return;
        const msg = String(e?.message || '');
        const mansUnavailable =
          msg.includes('503')
          || msg.includes('RECEIPT_INTEGRITY')
          || msg.includes('mans-preparedness');
        if (mansUnavailable) {
          onMansError?.('MANS_RECEIPTS_ENDPOINT_UNAVAILABLE');
          setError('MANS_RECEIPTS_ENDPOINT_UNAVAILABLE');
        } else {
          setError(msg || String(e));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [patientId, chart, onMansLoaded, onMansError]);

  const holds = acuteHoldPills(chart, clinicalState);
  const dossier = mans?.world_mbd4_aml_dossier;
  const paywalled = dossier?.paywalled_pmids;
  const donorSafeguard = dossier?.donor_testing_safeguard;
  const cooperN = Array.isArray(mans?.cooper2026_variants) ? mans.cooper2026_variants.length : null;

  if (loading) {
    return (
      <Box data-testid="arbiter-tab1-loading" sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error === 'MANS_RECEIPTS_ENDPOINT_UNAVAILABLE') {
    return (
      <Alert severity="error" data-testid="mans-unavailable-alert">
        MANS_RECEIPTS_ENDPOINT_UNAVAILABLE — no invented trial or fork counts rendered.
      </Alert>
    );
  }

  if (error) {
    return <Alert severity="error">{error}</Alert>;
  }

  const seriesLen = Array.isArray(ca125History?.series) ? ca125History.series.length
    : Array.isArray(ca125History?.points) ? ca125History.points.length
      : Array.isArray(ca125History) ? ca125History.length : null;

  return (
    <Stack spacing={2} data-testid="arbiter-tab1-acute">
      <Typography variant="h6" fontWeight={800}>Acute Emergency &amp; Consult Brief</Typography>

      {clinicalState?.mode === 'STATE_0' && (
        <Alert severity="error" data-testid="acute-heme-alert">
          STATE 0: ACUTE HEME LOCK — hematologic triggers: {clinicalState.acuteTriggers.join(', ')}
        </Alert>
      )}

      <Box>
        <Typography variant="subtitle2" color="text.secondary">Non-dismissible hold pills</Typography>
        {holds.map((h) => (
          <Box key={h.drug} className="arbiter-hold-pill" data-testid={`hold-pill-${h.drug}`}>
            <Typography fontWeight={700}>{h.drug}</Typography>
            {h.reasons.map((r) => (
              <Typography key={r} variant="caption" display="block">{r}</Typography>
            ))}
          </Box>
        ))}
      </Box>

      <Typography variant="body2">
        CA-125 ledger points: {seriesLen ?? DATA_UNAVAILABLE} · monitoring_plan: {monitoringPlan ? 'loaded' : DATA_UNAVAILABLE}
      </Typography>

      <Box data-testid="bmt-donor-safeguard">
        <Typography variant="subtitle1" fontWeight={700}>BMT Donor Safeguard</Typography>
        {dossier ? (
          <>
            <Typography variant="body2">
              {typeof donorSafeguard === 'string' ? donorSafeguard : (donorSafeguard?.headline || 'donor_testing_safeguard')} · cooper2026_variants: {cooperN ?? DATA_UNAVAILABLE}
            </Typography>
            <Typography variant="caption" display="block">
              paywalled_pmids: {Array.isArray(paywalled) ? paywalled.length : DATA_UNAVAILABLE}
            </Typography>
          </>
        ) : (
          <Typography variant="body2">{DATA_UNAVAILABLE}</Typography>
        )}
      </Box>

      {guardclinical_hma(mans)}

      <TumorBoardPgxPanel patientChart={chart} topV4DrugNames={[]} />

      <Button variant="outlined" data-testid="export-consult-brief-btn" onClick={() => import('../../../components/dossier/ind/INDDocumentGenerator')}>
        Export Consult Brief (lazy)
      </Button>
    </Stack>
  );
}

function guardclinical_hma(mans) {
  const guard = mans?.beataml_priming?.scope_guardrails;
  if (!guard) return null;
  return (
    <Alert severity="warning" data-testid="hma-ven-guardrail">
      clinical_hma_ven_os_validated: {String(guard.clinical_hma_ven_os_validated)}
      {guard.hsct_bias_warning ? ` — ${guard.hsct_bias_warning}` : ''}
      {Array.isArray(guard.absent_drugs) && guard.absent_drugs.length > 0
        ? ` · absent_drugs: ${guard.absent_drugs.join(', ')}`
        : ''}
      {Array.isArray(guard.items) && guard.items.length > 0
        ? ` · scope_guardrails.items: ${guard.items.length}`
        : ''}
    </Alert>
  );
}