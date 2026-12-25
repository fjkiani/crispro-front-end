import React, { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Container,
  FormControlLabel,
  Grid,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
  MenuItem,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useTumorBoardBundle } from '../../hooks/useTumorBoardBundle';
import { useAyeshaScenarios } from '../../hooks/useAyeshaTherapyFitBundle';
import { JOURNEY_EFFICACY_MODE } from '../../constants/journeyEfficacy';
import { fingerprintLocalInputs, hasLocalBiomarkerDraft } from '../../utils/ayeshaBundleSessionPersistence';
import BundleRefreshBanner from '../../components/ayesha/shared/BundleRefreshBanner';
import DrugRankingPanel from '../../components/ayesha/DrugRankingPanel';
import BoardHeader from '../../components/ayesha/tumor-board/BoardHeader';
import IntelligencePanel from '../../components/ayesha/tumor-board/IntelligencePanel';
import SimulationControl from '../../components/ayesha/tumor-board/SimulationControl';
import OpportunityPanel from '../../components/ayesha/tumor-board/OpportunityPanel';
import EvidenceVault from '../../components/ayesha/tumor-board/EvidenceVault';
import TumorBoardTrials from '../../components/ayesha/tumor-board/TumorBoardTrials';
import TherapyFitV4Section from '../../components/therapy-fit/TherapyFitV4Section';
import {
  Ca125KineticsTrajectoryCard,
  ImmunotherapyArbiterPanel,
  MatrixRegimenHazardPanel,
  TumorBoardEvidencePanel,
  TumorBoardPgxPanel,
  TumorBoardResistanceSlPanel,
  TumorBoardSignOffPanel,
  UniversalTrialsRankerPanel,
} from '../../components/tumor-board';
import {
  DEFAULT_PATIENT_ID,
  deriveDoctor8dVectorFromV4,
  fetchDoctorCaseResolution,
  fetchPatientRoster,
  isAyeshaPatient,
  matchTrials,
} from '../../lib/patientApi';
import {
  resolveTherapyFitDrugPartition,
  topDrugNamesFromPartition,
} from '../../lib/therapyFitDrugPartition';
import {
  defaultTherapy,
  drugName,
  extractDiagnosisLabel,
} from '../../components/tumor-board/tumorBoardHelpers';

const LEGACY_BUNDLE_PATIENTS = new Set([DEFAULT_PATIENT_ID, 'AK', 'ayesha', 'ayesha_11_17_25']);

function safeArray(v) { return Array.isArray(v) ? v : []; }
function safeObj(v) { return v && typeof v === 'object' ? v : {}; }

function TabPanel({ children, value, index, ...other }) {
  return (
    <div role="tabpanel" hidden={value !== index} {...other}>
      {value === index && <Box sx={{ pt: 3 }}>{children}</Box>}
    </div>
  );
}

function deriveUnlockAssays({ chart, v4Data }) {
  const assays = [];
  const tc = v4Data?.tier_completeness || {};
  const tumor = chart?.tumor_context || {};
  const biomarkers = chart?.biomarkers || {};
  const hrd = biomarkers.hrd_score ?? tumor.hrd_score ?? tumor.hrd?.score;
  const tmb = biomarkers.tmb ?? tumor.tmb ?? tumor.tmb_score;
  const ca125Series = chart?.therapy_fit_v4_input?.tier3_kinetics?.ca125_series
    || tumor.ca125_history
    || chart?.ca125_history
    || [];
  const disease = String(chart?.cancer_type || chart?.disease || chart?.diagnosis?.primary || '').toLowerCase();
  const ovarian = /ovar|hgsoc|hgs/.test(disease);

  const rnaPresent = tc.tier2_rna_present ?? tc.tier2_rna;
  if (rnaPresent === false || (rnaPresent == null && !tumor.expression && !chart?.therapy_fit_v4_input?.tier2_rna)) {
    assays.push({
      id: 'rna_seq',
      label: 'Tumor RNA-seq Expression Panel (unlocks Door-2 dormancy & D2/D6/D7 axes)',
    });
  }
  if (hrd === null || hrd === undefined || hrd === '') {
    assays.push({ id: 'hrd', label: 'Somatic HRD / GIS Assay' });
  }
  if (tmb === null || tmb === undefined || tmb === '') {
    assays.push({ id: 'tmb', label: 'CGP TMB / MSI Panel' });
  }
  if (ovarian && (!Array.isArray(ca125Series) || ca125Series.length < 3)) {
    assays.push({ id: 'ca125', label: 'Serial CA-125 (>=3 cycles for KELIM)' });
  }
  return assays;
}

export default function PatientStrategyBoard({ patientId: patientIdProp, onPatientChange } = {}) {
  const [level, setLevel] = useState('l1');
  const [scenarioId, setScenarioId] = useState(null);
  const [l3ScenarioId, setL3ScenarioId] = useState(null);
  const [patientId, setPatientId] = useState(patientIdProp || DEFAULT_PATIENT_ID);
  const [roster, setRoster] = useState([]);
  const [rosterError, setRosterError] = useState(null);
  const [chart, setChart] = useState(null);
  const [v4Data, setV4Data] = useState(null);
  const [activeTab, setActiveTab] = useState(0);
  const [trialsPayload, setTrialsPayload] = useState(null);
  const [caseResolution, setCaseResolution] = useState(null);
  const [caseLoading, setCaseLoading] = useState(false);
  const [caseError, setCaseError] = useState(null);
  const [orderedTests, setOrderedTests] = useState([]);
  const [regimenHazardResult, setRegimenHazardResult] = useState(null);
  const [bilinearTrials, setBilinearTrials] = useState(null);
  const [pathATrials, setPathATrials] = useState(null);
  const [selectedTrialsForMtb, setSelectedTrialsForMtb] = useState([]);

  useEffect(() => {
    if (patientIdProp && patientIdProp !== patientId) setPatientId(patientIdProp);
  }, [patientIdProp]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePatientSelect = (id) => {
    setPatientId(id);
    setChart(null);
    setV4Data(null);
    setTrialsPayload(null);
    setCaseResolution(null);
    setRegimenHazardResult(null);
    setBilinearTrials(null);
    setPathATrials(null);
    setSelectedTrialsForMtb([]);
    setOrderedTests([]);
    onPatientChange?.(id);
  };

  useEffect(() => {
    let cancelled = false;
    fetchPatientRoster()
      .then((res) => {
        if (cancelled) return;
        // Live API returns { roster, triage, error } — not a bare array.
        const list = Array.isArray(res)
          ? res
          : (Array.isArray(res?.roster) ? res.roster : []);
        setRoster(list);
        if (res?.error && list.length === 0) {
          setRosterError(res.error?.message || String(res.error));
        }
      })
      .catch((e) => { if (!cancelled) setRosterError(e.message); });
    return () => { cancelled = true; };
  }, []);

  const legacyBundleEnabled = LEGACY_BUNDLE_PATIENTS.has(patientId)
    || LEGACY_BUNDLE_PATIENTS.has(String(patientId).toUpperCase());

  const localPreviewActive = hasLocalBiomarkerDraft();

  const {
    data: bundle,
    isLoading: bundleLoading,
    isFetching: bundleFetching,
    error: bundleError,
  } = useTumorBoardBundle(
    {
      level,
      scenarioId,
      l3ScenarioId,
      efficacyMode: JOURNEY_EFFICACY_MODE,
    },
    { enabled: legacyBundleEnabled },
  );

  const scenariosQ = useAyeshaScenarios({ enabled: legacyBundleEnabled });
  const l2Scenarios = safeArray(scenariosQ.data?.l2_scenarios);
  const l3Scenarios = safeArray(scenariosQ.data?.l3_scenarios);
  const scenariosLoading = scenariosQ.isLoading;
  const scenariosError = scenariosQ.error;

  const activeKey = level === 'l1' ? 'L1' : level === 'l2' ? 'L2' : 'L3';
  const levels = safeObj(bundle?.levels);
  const activeLevelData = levels[activeKey] || null;
  const drugs = safeArray(activeLevelData?.efficacy?.drugs);
  const completeness = safeObj(activeLevelData?.completeness);
  const missing = safeArray(completeness.missing);
  const testsNeeded = safeArray(bundle?.tests_needed);
  const headerMeta = safeObj(bundle?.metadata);

  const drugRankingScenarioLabel = useMemo(() => {
    let scenarioLabel = activeLevelData?.scenario_label || 'L1 baseline';
    if (activeKey === 'L2' && scenarioId) {
      const s = l2Scenarios.find((x) => x.id === scenarioId);
      scenarioLabel = s?.meta?.description || s?.name || scenarioId;
    } else if (activeKey === 'L3' && l3ScenarioId) {
      const s = l3Scenarios.find((x) => x.id === l3ScenarioId);
      scenarioLabel = s?.meta?.description || s?.name || l3ScenarioId;
    }
    return scenarioLabel;
  }, [activeKey, scenarioId, l3ScenarioId, l2Scenarios, l3Scenarios, activeLevelData]);
  const slPayload = activeLevelData?.synthetic_lethality || bundle?.synthetic_lethality || null;
  const resistanceGate = activeLevelData?.resistance_gate || null;

  const v4DrugPartition = useMemo(
    () => resolveTherapyFitDrugPartition(v4Data),
    [v4Data],
  );

  const rosterOptions = useMemo(() => {
    const opts = roster.map((r) => ({
      id: r.patient_id || r.patientId || r.id,
      label: `${r.patient_id || r.patientId || r.id}${r.name || r.full_name ? ` — ${r.name || r.full_name}` : ''}`,
    })).filter((o) => o.id);
    if (!opts.find((o) => o.id === patientId)) {
      opts.unshift({ id: patientId, label: patientId });
    }
    return opts;
  }, [roster, patientId]);

  const topV4DrugNames = useMemo(() => {
    const partition = resolveTherapyFitDrugPartition(v4Data);
    const fromPartition = topDrugNamesFromPartition(partition, 5);
    if (fromPartition.length) return fromPartition;
    return safeArray(v4Data?.ranked_drugs).slice(0, 5).map(drugName).filter(Boolean);
  }, [v4Data]);

  const unlockAssays = useMemo(
    () => deriveUnlockAssays({ chart, v4Data }),
    [chart, v4Data],
  );

  const evidenceSeedQuery = useMemo(() => {
    const dx = extractDiagnosisLabel(chart);
    const genes = []
      .concat(chart?.germline_variants || [])
      .concat(chart?.somatic_mutations || [])
      .concat(chart?.tumor_context?.somatic_mutations || [])
      .concat(chart?.mutations || [])
      .map((m) => (typeof m === 'string' ? m.split(/\s+/)[0] : m?.gene))
      .filter(Boolean)
      .slice(0, 4);
    const drug = defaultTherapy(v4Data) || topV4DrugNames[0] || '';
    return [dx, genes.join(' '), drug, 'synthetic lethality'].filter(Boolean).join(' ').trim();
  }, [chart, v4Data, topV4DrugNames]);

  const defaultTrialNct = useMemo(() => {
    const queued = selectedTrialsForMtb[0];
    if (queued) return queued;
    const b = bilinearTrials?.ranked?.[0];
    if (b?.nct_id) return b.nct_id;
    const p = pathATrials?.matches?.[0];
    if (p?.trial_id || p?.nct_id) return p.trial_id || p.nct_id;
    const t = trialsPayload?.trials?.[0];
    return t?.nct_id || t?.nctId || null;
  }, [selectedTrialsForMtb, bilinearTrials, pathATrials, trialsPayload]);

  // Keep AK NYC eligibility / vector-search payload available for supplemental section + SL panel.
  useEffect(() => {
    let cancelled = false;
    setTrialsPayload(null);
    if (!patientId || (!chart && !v4Data)) return undefined;
    (async () => {
      try {
        const result = await matchTrials({
          patientId,
          chart,
          therapyFitResponse: v4Data,
          query: extractDiagnosisLabel(chart),
          topK: 10,
        });
        if (!cancelled) setTrialsPayload(result);
      } catch {
        if (!cancelled) setTrialsPayload(null);
      }
    })();
    return () => { cancelled = true; };
  }, [patientId, chart, v4Data]);

  useEffect(() => {
    let cancelled = false;
    if (!v4Data || !chart) {
      setCaseResolution(null);
      return undefined;
    }
    setCaseLoading(true);
    setCaseError(null);
    const derived = deriveDoctor8dVectorFromV4(v4Data, chart);
    fetchDoctorCaseResolution({
      disease: derived.disease,
      mechanismVector: derived.mechanismVector,
      testedAxes: derived.testedAxes,
      germlineVariants: derived.germlineVariants,
    })
      .then((body) => { if (!cancelled) setCaseResolution(body); })
      .catch((e) => {
        if (!cancelled) {
          setCaseError(e.message);
          setCaseResolution(null);
        }
      })
      .finally(() => { if (!cancelled) setCaseLoading(false); });
    return () => { cancelled = true; };
  }, [v4Data, chart]);

  const handleSelectL1 = () => { setLevel('l1'); setScenarioId(null); setL3ScenarioId(null); };
  const handleRunL2 = (sid) => { setLevel('l2'); setScenarioId(sid); setL3ScenarioId(null); };
  const handleRunL3 = (l2BaseId, l3Id) => { setLevel('l3'); setScenarioId(l2BaseId); setL3ScenarioId(l3Id); };

  const toggleOrderedTest = (label) => {
    setOrderedTests((prev) => (
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]
    ));
  };

  const queueTrialForMtb = (nctId) => {
    if (!nctId) return;
    setSelectedTrialsForMtb((prev) => (
      prev.includes(nctId) ? prev : [...prev, nctId]
    ));
  };

  const diagnosis = chart?.diagnosis?.primary || chart?.cancer_type || chart?.disease || '—';
  const stage = chart?.stage || chart?.stage_info?.stage || chart?.diagnosis?.stage || '—';
  const germlineStatus = chart?.germline_status || (safeArray(chart?.germline_variants).length ? 'recorded' : 'unknown');
  const histotype = chart?.histotype || chart?.tumor_context?.histotype || '—';
  const completenessScore = chart?.completeness_score
    ?? chart?.tumor_context?.completeness
    ?? v4Data?.tier_completeness;

  return (
    <Box sx={{ bgcolor: '#020617', minHeight: '100vh', py: 4, px: { xs: 2, md: 4 } }}>
      <Container maxWidth="2xl">
        <Box
          sx={{
            mb: 3,
            p: 2,
            bgcolor: '#0f172a',
            borderRadius: 3,
            border: '1px solid #1e293b',
          }}
        >
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ md: 'center' }}>
            <Box>
              <Typography variant="h5" sx={{ color: '#e2e8f0', fontWeight: 800 }}>
                Molecular Tumor Board Workbench
              </Typography>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
                <Chip size="small" label={patientId} color="primary" />
                <Chip size="small" label={chart?.name || chart?.full_name || chart?.initials || patientId} />
                <Chip size="small" label={`Dx: ${diagnosis}`} variant="outlined" />
                <Chip size="small" label={`Stage: ${stage}`} variant="outlined" />
                <Chip size="small" label={`Germline: ${germlineStatus}`} variant="outlined" />
                <Chip size="small" label={`Histotype: ${histotype}`} variant="outlined" />
                {completenessScore != null && typeof completenessScore !== 'object' && (
                  <Chip size="small" label={`Completeness: ${completenessScore}`} color="success" variant="outlined" />
                )}
                <Chip size="small" label="RUO" color="warning" />
              </Stack>
            </Box>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <TextField
                select
                size="small"
                label="Quick-switch patient"
                value={patientId}
                onChange={(e) => handlePatientSelect(e.target.value)}
                sx={{ minWidth: 260, '& .MuiInputBase-root': { color: '#e2e8f0' }, '& .MuiInputLabel-root': { color: '#94a3b8' } }}
              >
                {rosterOptions.map((o) => (
                  <MenuItem key={o.id} value={o.id}>{o.label}</MenuItem>
                ))}
              </TextField>
              <Button
                component={RouterLink}
                to={`/medical-records/${encodeURIComponent(patientId)}`}
                variant="outlined"
                size="small"
              >
                Open EMR chart
              </Button>
            </Stack>
          </Stack>
          {rosterError && <Alert severity="warning" sx={{ mt: 1.5 }}>Roster unavailable: {String(rosterError)}</Alert>}
        </Box>

        <Box sx={{ bgcolor: '#0f172a', borderRadius: 3, border: '1px solid #1e293b', overflow: 'hidden' }}>
          <Tabs
            value={activeTab}
            onChange={(_, v) => setActiveTab(v)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{
              borderBottom: '1px solid #1e293b',
              px: 2,
              pt: 1,
              '& .MuiTab-root': {
                color: '#64748b',
                fontWeight: 700,
                textTransform: 'none',
                fontSize: '0.9rem',
                minHeight: 48,
                '&.Mui-selected': { color: '#c7d2fe' },
              },
              '& .MuiTabs-indicator': { bgcolor: '#6366f1', height: 3 },
            }}
          >
            <Tab label="1 · Therapy Fit v4 & Door/Gate" />
            <Tab label="2 · Trials & Case Resolution" />
            <Tab label="3 · Resistance & Monitoring" />
            <Tab label="4 · PGx Safety & CPIC" />
            <Tab label="5 · Evidence & MTB Sign-Off" />
            <Tab label="6 · IO & CAR-T Arbiter" />
          </Tabs>

          {/* TAB 1 — Therapy Fit + Matrix Regimen Hazard */}
          <TabPanel value={activeTab} index={0}>
            <Box sx={{ px: 2, pb: 3 }}>
              <TherapyFitV4Section
                patientId={patientId}
                onChart={setChart}
                onV4Loaded={setV4Data}
                onResponse={setV4Data}
              />
              <MatrixRegimenHazardPanel
                patientId={patientId}
                v4Result={v4Data}
                onResult={setRegimenHazardResult}
              />
              {v4Data && v4DrugPartition.mode === 'UNPARTITIONED_FALLBACK' && (
                <Alert severity="warning" sx={{ mt: 2 }} data-testid="strategy-board-v4-partition">
                  UNPARTITIONED_FALLBACK — v4 ranked_drugs only; bedside / exploratory partition keys absent.
                </Alert>
              )}
              {legacyBundleEnabled && (
                <Accordion
                  disableGutters
                  sx={{
                    mt: 2,
                    bgcolor: '#0b1220',
                    color: '#cbd5e1',
                    border: '1px solid #1e293b',
                    '&:before': { display: 'none' },
                  }}
                >
                  <AccordionSummary expandIcon={<ExpandMoreIcon sx={{ color: '#94a3b8' }} />}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                      Historical L1/L2/L3 Bundle Comparison (AK Reference)
                    </Typography>
                  </AccordionSummary>
                  <AccordionDetails>
                    {(bundleError || scenariosError) && (
                      <Alert severity="warning" sx={{ mb: 2 }}>
                        Legacy bundle unavailable: {bundleError?.message || scenariosError?.message}
                      </Alert>
                    )}
                    {(bundleLoading || scenariosLoading) && (
                      <Box sx={{ textAlign: 'center', py: 3 }}>
                        <CircularProgress size={36} />
                      </Box>
                    )}
                    {!bundleLoading && !scenariosLoading && bundle && (
                      <>
                        <BoardHeader
                          metadata={headerMeta}
                          isPreview={localPreviewActive}
                          rawBundle={bundle}
                          title={`Strategy board · efficacy mode ${JOURNEY_EFFICACY_MODE}`}
                        />
                        {localPreviewActive && (
                          <Alert severity="warning" sx={{ mb: 2 }}>
                            Local browser draft biomarkers are not merged into server rankings. Use server POST only unless explicit local preview is enabled in tumor board flow.
                          </Alert>
                        )}
                        <BundleRefreshBanner isFetching={bundleFetching} isLoading={bundleLoading} />
                        <Grid container spacing={3} sx={{ mb: 2 }}>
                          <Grid item xs={12} md={6}>
                            <IntelligencePanel completeness={completeness} missing={missing} />
                          </Grid>
                          <Grid item xs={12} md={6}>
                            <SimulationControl
                              level={level}
                              onSelectL1={handleSelectL1}
                              onSelectL2={handleRunL2}
                              onSelectL3={handleRunL3}
                              scenarioId={scenarioId}
                              l3ScenarioId={l3ScenarioId}
                            />
                          </Grid>
                        </Grid>
                        <DrugRankingPanel
                          drugs={drugs}
                          context={{
                            level: activeKey,
                            scenario: drugRankingScenarioLabel,
                            inputs: activeLevelData?.inputs_used,
                            provenance: activeLevelData?.efficacy?.provenance,
                          }}
                          title="ARSENAL (LEGACY DRUG RANKING)"
                        />
                        <Box sx={{ mt: 2 }}>
                          <OpportunityPanel
                            slPayload={slPayload}
                            resistanceGate={resistanceGate}
                            levelKey={activeKey}
                            testsNeeded={testsNeeded}
                            missing={missing}
                          />
                        </Box>
                        <Box sx={{ mt: 2 }}>
                          <EvidenceVault
                            levelData={activeLevelData}
                            activeKey={activeKey}
                            level={level}
                            drugsCount={drugs.length}
                            l2Scenarios={l2Scenarios}
                            l3Scenarios={l3Scenarios}
                            onRunL2={handleRunL2}
                            onRunL3={handleRunL3}
                            isPreview={localPreviewActive}
                            rawBundle={bundle}
                          />
                        </Box>
                      </>
                    )}
                  </AccordionDetails>
                </Accordion>
              )}
            </Box>
          </TabPanel>

          {/* TAB 2 — Universal trials for ALL patients */}
          <TabPanel value={activeTab} index={1}>
            <Box sx={{ px: 2, pb: 3 }}>
              <UniversalTrialsRankerPanel
                patientId={patientId}
                chart={chart}
                v4Result={v4Data}
                selectedTrialsForMtb={selectedTrialsForMtb}
                onQueueForMtb={queueTrialForMtb}
                onBilinearResult={setBilinearTrials}
                onPathAResult={setPathATrials}
              />

              {isAyeshaPatient(patientId) && (
                <Box sx={{ mt: 2 }}>
                  <Typography variant="subtitle1" sx={{ color: '#cbd5e1', fontWeight: 700, mb: 1 }}>
                    AK Supplemental · NYC-Metro Ovarian Eligibility Checklist
                  </Typography>
                  <TumorBoardTrials
                    patientId={patientId}
                    chart={chart}
                    therapyFitResponse={v4Data}
                    onResult={setTrialsPayload}
                    initialResult={trialsPayload}
                  />
                </Box>
              )}

              <Box sx={{ mt: 3, p: 2, border: '1px solid #1e293b', borderRadius: 2 }}>
                <Typography variant="h6" sx={{ color: '#e2e8f0', fontWeight: 700, mb: 1 }}>
                  Doctor case-resolution (missingness-aware)
                </Typography>
                {caseLoading && <CircularProgress size={28} />}
                {caseError && <Alert severity="warning" sx={{ mb: 1 }}>Case resolution: {caseError}</Alert>}
                {caseResolution?.missingness_warning && (
                  <Alert severity="info" sx={{ mb: 1 }}>{caseResolution.missingness_warning}</Alert>
                )}
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
                  {safeArray(caseResolution?.vector_inputs_observed).map((x) => (
                    <Chip key={`obs-${x}`} size="small" color="success" label={x} />
                  ))}
                  {safeArray(caseResolution?.vector_inputs_missing).map((x) => (
                    <Chip key={`miss-${x}`} size="small" color="warning" label={`missing: ${x}`} />
                  ))}
                </Stack>
                {safeArray(caseResolution?.ranked_options).length > 0 && (
                  <Box sx={{ overflowX: 'auto' }}>
                    <Typography variant="subtitle2" sx={{ color: '#cbd5e1', mb: 1 }}>Holistic score options</Typography>
                    {caseResolution.ranked_options.slice(0, 12).map((opt, i) => (
                      <Box key={opt.nct_id || opt.trial_id || i} sx={{ mb: 1, p: 1.5, bgcolor: '#020617', borderRadius: 1 }}>
                        <Typography variant="body2" sx={{ color: '#e2e8f0', fontWeight: 700 }}>
                          {opt.title || opt.nct_id || opt.name || `Option ${i + 1}`}
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#94a3b8' }}>
                          holistic={opt.holistic_score ?? '—'} · mechanism={opt.mechanism_fit_score ?? '—'} · eligibility={opt.eligibility_score ?? '—'} · pgx={opt.pgx_safety_score ?? '—'} · resistance={opt.resistance_risk_score ?? '—'}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                )}
              </Box>

              <Box sx={{ mt: 3, p: 2, border: '1px solid #1e293b', borderRadius: 2 }}>
                <Typography variant="h6" sx={{ color: '#e2e8f0', fontWeight: 700, mb: 1 }}>
                  Recommended unlocking assays
                </Typography>
                {unlockAssays.length === 0 ? (
                  <Alert severity="success">No missingness-driven assay unlocks detected from current chart fields.</Alert>
                ) : (
                  unlockAssays.map((a) => (
                    <FormControlLabel
                      key={a.id}
                      control={(
                        <Checkbox
                          checked={orderedTests.includes(a.label)}
                          onChange={() => toggleOrderedTest(a.label)}
                        />
                      )}
                      label={<Typography variant="body2" sx={{ color: '#cbd5e1' }}>{a.label}</Typography>}
                    />
                  ))
                )}
                <Typography variant="caption" sx={{ color: '#64748b', display: 'block', mt: 1 }}>
                  Checked assays are added to Tab 5 MTB Sign-Off ordered_tests.
                </Typography>
              </Box>
            </Box>
          </TabPanel>

          {/* TAB 3 — Resistance + CA-125 */}
          <TabPanel value={activeTab} index={2}>
            <Box sx={{ px: 2, pb: 3 }}>
              <Ca125KineticsTrajectoryCard patientId={patientId} patientChart={chart} />
              <TumorBoardResistanceSlPanel
                patientChart={chart}
                trialsPayload={trialsPayload}
                v4Result={v4Data}
                bundle={bundle || v4Data}
              />
            </Box>
          </TabPanel>

          {/* TAB 4 — PGx */}
          <TabPanel value={activeTab} index={3}>
            <Box sx={{ px: 2, pb: 3 }}>
              <TumorBoardPgxPanel patientChart={chart} topV4DrugNames={topV4DrugNames} />
            </Box>
          </TabPanel>

          {/* TAB 5 — Evidence + Sign-Off + clinical packet */}
          <TabPanel value={activeTab} index={4}>
            <Box sx={{ px: 2, pb: 3 }}>
              <TumorBoardEvidencePanel
                patientChart={chart}
                v4Data={v4Data}
                defaultQuery={evidenceSeedQuery}
              />
              <Box sx={{ mt: 3 }}>
                <TumorBoardSignOffPanel
                  patientId={patientId}
                  patientChart={chart}
                  v4Data={v4Data}
                  orderedTests={orderedTests}
                  onOrderedTestsChange={setOrderedTests}
                  pgxClearance={safeArray(chart?.germline_variants).length
                    ? `${safeArray(chart.germline_variants).length} germline variant(s) on chart — review Tab 4`
                    : 'No actionable CPIC pharmacogene variants recorded'}
                  defaultTrialNct={defaultTrialNct}
                  regimenHazardResult={regimenHazardResult}
                  bilinearTrials={bilinearTrials}
                  pathATrials={pathATrials}
                  selectedTrialsForMtb={selectedTrialsForMtb}
                />
              </Box>
            </Box>
          </TabPanel>

          {/* TAB 6 — IO / CAR-T Arbiter */}
          <TabPanel value={activeTab} index={5}>
            <Box sx={{ px: 2, pb: 3 }}>
              <ImmunotherapyArbiterPanel />
            </Box>
          </TabPanel>
        </Box>
      </Container>
    </Box>
  );
}
