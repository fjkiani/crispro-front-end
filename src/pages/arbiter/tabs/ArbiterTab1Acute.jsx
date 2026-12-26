import React, { Suspense, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Stack, Table, TableBody, TableCell,
  TableHead, TableRow, Typography,
} from '@mui/material';
import { fetchMansPreparedness } from '../../../lib/arbiterApi';
import {
  fetchPatientCa125History,
  fetchPatientMonitoringPlan,
} from '../../../lib/patientApi';
import { acuteHoldPills } from '../deriveClinicalState';
import TumorBoardPgxPanel from '../../../components/tumor-board/TumorBoardPgxPanel';
import Ca125KineticsTrajectoryCard from '../../../components/tumor-board/Ca125KineticsTrajectoryCard';

const DATA_UNAVAILABLE = 'DATA_UNAVAILABLE';
const LazyINDDocumentGenerator = React.lazy(() => import('../../../components/dossier/ind/INDDocumentGenerator'));

const STAT_ORDERS = [
  { id: 'cbc', label: 'STAT CBC with differential + peripheral smear' },
  { id: 'blasts', label: 'STAT blast count / flow cytometry if circulating blasts' },
  { id: 'ca125', label: 'STAT CA-125 (discordant marker vs CBC)' },
  { id: 'ngs', label: 'Day-0 myeloid NGS (POST /api/tumor/ingest_ngs)' },
  { id: 'coag', label: 'STAT coags if platelets < 75 or Bevacizumab exposure' },
];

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
  const [showPrint, setShowPrint] = useState(false);
  const [ordered, setOrdered] = useState({});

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
  const cases = Array.isArray(dossier?.cases) ? dossier.cases : [];
  const cooperCases = cases.filter((c) => String(c.case_label || '').startsWith('COOPER_'));
  const pallesPub = dossier?.key_publications?.palles_2022;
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

  const series = Array.isArray(ca125History?.history) ? ca125History.history
    : Array.isArray(ca125History?.series) ? ca125History.series
      : Array.isArray(ca125History?.points) ? ca125History.points
        : Array.isArray(ca125History) ? ca125History : [];
  const serialCbc = Array.isArray(chart?.cbc_history) ? chart.cbc_history
    : Array.isArray(chart?.labs?.cbc_history) ? chart.labs.cbc_history
      : Array.isArray(chart?.hematology_history) ? chart.hematology_history
        : [];
  const planRoot = monitoringPlan?.monitoring_plan || monitoringPlan;
  const ca125Mon = planRoot?.ca125_monitoring || planRoot;
  const labs = clinicalState?.labs || {};

  return (
    <Stack spacing={2} data-testid="arbiter-tab1-acute">
      <Typography variant="h6" fontWeight={800}>Acute Emergency &amp; Consult Brief</Typography>

      {clinicalState?.mode === 'STATE_0' && (
        <Alert severity="error" data-testid="acute-heme-alert">
          STATE 0: ACUTE HEME LOCK — hematologic triggers: {clinicalState.acuteTriggers.join(', ')}
        </Alert>
      )}

      <Box data-testid="serial-cbc-ca125">
        <Typography variant="subtitle1" fontWeight={700}>Serial CBC + discordant CA-125</Typography>
        <Typography variant="caption" display="block" data-testid="serial-cbc-status">
          serial_cbc_history: {serialCbc.length ? `${serialCbc.length} draws` : DATA_UNAVAILABLE}
        </Typography>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>blasts_pct</TableCell>
              <TableCell>anc</TableCell>
              <TableCell>platelets</TableCell>
              <TableCell>hgb</TableCell>
              <TableCell>CA-125 ledger points</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            <TableRow>
              <TableCell>{labs.blastsPct ?? DATA_UNAVAILABLE}</TableCell>
              <TableCell>{labs.anc ?? DATA_UNAVAILABLE}</TableCell>
              <TableCell>{labs.platelets ?? DATA_UNAVAILABLE}</TableCell>
              <TableCell>{labs.hgb ?? DATA_UNAVAILABLE}</TableCell>
              <TableCell>{series.length || DATA_UNAVAILABLE}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
        {serialCbc.length > 0 && (
          <Table size="small" data-testid="serial-cbc-table">
            <TableHead>
              <TableRow>
                <TableCell>date</TableCell>
                <TableCell>blasts_pct</TableCell>
                <TableCell>anc</TableCell>
                <TableCell>platelets</TableCell>
                <TableCell>hgb</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {serialCbc.slice(0, 12).map((pt, i) => (
                <TableRow key={pt.date || pt.draw_date || i}>
                  <TableCell>{pt.date || pt.draw_date || pt.timestamp || '—'}</TableCell>
                  <TableCell>{pt.blasts_pct ?? pt.blasts ?? '—'}</TableCell>
                  <TableCell>{pt.anc ?? '—'}</TableCell>
                  <TableCell>{pt.platelets ?? pt.plt ?? '—'}</TableCell>
                  <TableCell>{pt.hgb ?? pt.hemoglobin ?? '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {series.length > 0 && (
          <Table size="small" data-testid="ca125-series-table">
            <TableHead>
              <TableRow>
                <TableCell>date</TableCell>
                <TableCell>CA-125</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {series.slice(0, 12).map((pt, i) => (
                <TableRow key={pt.date || pt.draw_date || i}>
                  <TableCell>{pt.date || pt.draw_date || pt.timestamp || '—'}</TableCell>
                  <TableCell>{pt.value ?? pt.ca125 ?? pt.ca125_value ?? '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Ca125KineticsTrajectoryCard patientId={patientId} patientChart={chart} />
      </Box>

      <Box data-testid="drug-hold-table">
        <Typography variant="subtitle1" fontWeight={700}>Dual-reason Drug Hold Table</Typography>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Drug</TableCell>
              <TableCell>Reason 1</TableCell>
              <TableCell>Reason 2</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {holds.map((h) => (
              <TableRow key={h.drug} data-testid={`hold-row-${h.drug}`}>
                <TableCell>{h.drug}</TableCell>
                <TableCell>{h.reasons[0]}</TableCell>
                <TableCell>{h.reasons[1]}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>

      <Box data-testid="stat-order-checklist">
        <Typography variant="subtitle1" fontWeight={700}>STAT diagnostic order checklist</Typography>
        {STAT_ORDERS.map((o) => (
          <Box key={o.id} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <input
              type="checkbox"
              checked={Boolean(ordered[o.id])}
              onChange={(e) => setOrdered((prev) => ({ ...prev, [o.id]: e.target.checked }))}
              data-testid={`stat-order-${o.id}`}
            />
            <Typography variant="body2">{o.label}</Typography>
          </Box>
        ))}
      </Box>

      <Box data-testid="bmt-donor-safeguard">
        <Typography variant="subtitle1" fontWeight={700}>BMT Donor Safeguard</Typography>
        {dossier ? (
          <>
            <Typography variant="body2">
              Cooper 2026 Cases 1 / 2A / 2B · Palles 2022 PMID {pallesPub?.pmid || DATA_UNAVAILABLE}
              {' · '}cooper2026_variants: {cooperN ?? DATA_UNAVAILABLE}
            </Typography>
            <Typography variant="caption" display="block" data-testid="monoallelic-donor-gap">
              Monoallelic / heterozygous donor evidence gap: only retrieved donor-testing guidance is Palles 2022; no independent monoallelic-donor outcome series in this dossier.
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, my: 1 }} data-testid="paywalled-pmids">
              {(Array.isArray(paywalled) ? paywalled : []).map((p) => (
                <Chip key={p} size="small" label={p} />
              ))}
              {!Array.isArray(paywalled) && <Typography variant="caption">{DATA_UNAVAILABLE}</Typography>}
            </Box>
            <Table size="small" data-testid="cooper-cases-table">
              <TableHead>
                <TableRow>
                  <TableCell>case_label</TableCell>
                  <TableCell>pmid</TableCell>
                  <TableCell>age_at_aml</TableCell>
                  <TableCell>frontline_regimen</TableCell>
                  <TableCell>data_completeness</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {cooperCases.map((c) => (
                  <TableRow key={c.case_label}>
                    <TableCell>{c.case_label}</TableCell>
                    <TableCell>{c.pmid}</TableCell>
                    <TableCell>{c.age_at_aml}</TableCell>
                    <TableCell>{c.frontline_regimen}</TableCell>
                    <TableCell>{c.data_completeness}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Box
              component="pre"
              data-testid="donor-safeguard-verbatim"
              sx={{ whiteSpace: 'pre-wrap', fontSize: '0.7rem', maxHeight: 240, overflow: 'auto' }}
            >
              {typeof donorSafeguard === 'string' ? donorSafeguard : JSON.stringify(donorSafeguard, null, 2)}
            </Box>
          </>
        ) : (
          <Typography variant="body2">{DATA_UNAVAILABLE}</Typography>
        )}
      </Box>

      {guardclinical_hma(mans)}

      <Box data-testid="pgx-safety-strip">
        <Typography variant="subtitle1" fontWeight={700}>PGx safety strip</Typography>
        <TumorBoardPgxPanel patientChart={chart} topV4DrugNames={[]} />
      </Box>

      <Box data-testid="monitoring-plan-cadence">
        <Typography variant="subtitle1" fontWeight={700}>POST /api/care/monitoring_plan cadence</Typography>
        {planRoot ? (
          <Typography variant="body2">
            ca125_monitoring: {ca125Mon?.cadence || ca125Mon?.interval || ca125Mon?.frequency || JSON.stringify(ca125Mon)}
            {planRoot?.mrd_cadence ? ` · mrd_cadence: ${planRoot.mrd_cadence}` : ''}
          </Typography>
        ) : (
          <Typography variant="body2">{DATA_UNAVAILABLE}</Typography>
        )}
      </Box>

      <Button
        variant="outlined"
        data-testid="export-consult-brief-btn"
        onClick={() => {
          setShowPrint(true);
          window.print();
        }}
      >
        Print / Export Consult Brief (lazy)
      </Button>
      {showPrint && (
        <Suspense fallback={<Typography>Loading consult brief exporter…</Typography>}>
          <Box data-testid="lazy-consult-brief-export">
            <LazyINDDocumentGenerator analysisData={{ metadata: { targetName: 'AK-CONSULT-BRIEF' } }} />
          </Box>
        </Suspense>
      )}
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
