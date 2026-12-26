import React, { Suspense, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import {
  buildTherapyFitV4Request,
  evaluateCompoundAdmissibility,
  matchTrials,
  rankTrials609,
  scoreAyeshaTherapyFitV4,
} from '../../../lib/patientApi';
import { API_ROOT } from '../../../lib/apiConfig';
import { buildAyeshaTherapyFitDrugUrl, getAyeshaTherapyFitScenariosUrl } from '../../../utils/ayeshaApi';
import ScenarioLibrarySection from '../../../components/therapy-fit/ScenarioLibrarySection';

const TherapyFitPartitionedDrugPanels = React.lazy(() => import('../../../components/therapy-fit/TherapyFitPartitionedDrugPanels'));
const DoorStateBlacklistPanel = React.lazy(() => import('../../../components/therapy-fit/DoorStateBlacklistPanel'));
const ImmunotherapyArbiterPanel = React.lazy(() => import('../../../components/tumor-board/ImmunotherapyArbiterPanel'));
const TumorBoardResistanceSlPanel = React.lazy(() => import('../../../components/tumor-board/TumorBoardResistanceSlPanel'));
const MatrixRegimenHazardPanel = React.lazy(() => import('../../../components/tumor-board/MatrixRegimenHazardPanel'));
const UniversalTrialsRankerPanel = React.lazy(() => import('../../../components/tumor-board/UniversalTrialsRankerPanel'));

function splitScenarios(payload) {
  if (!payload || typeof payload !== 'object') return { l2: [], l3: [], cache: null };
  const l2 = payload.l2_scenarios || payload.l2 || payload.scenarios?.l2 || [];
  const l3 = payload.l3_scenarios || payload.l3 || payload.scenarios?.l3 || [];
  if (Array.isArray(payload) ) return { l2: payload, l3: [], cache: null };
  return {
    l2: Array.isArray(l2) ? l2 : [],
    l3: Array.isArray(l3) ? l3 : [],
    cache: payload.preview_cache || payload.previewCache || null,
  };
}

export default function ArbiterTab4Therapy({ patientId, chart, clinicalState, door }) {
  const [loading, setLoading] = useState(true);
  const [v4, setV4] = useState(null);
  const [scenarios, setScenarios] = useState(null);
  const [admissibility, setAdmissibility] = useState(null);
  const [admissibilityVerdicts, setAdmissibilityVerdicts] = useState([]);
  const [rank609, setRank609] = useState(null);
  const [matchPatient, setMatchPatient] = useState(null);
  const [drugName, setDrugName] = useState('');
  const [drugDetail, setDrugDetail] = useState(null);
  const [drugError, setDrugError] = useState(null);

  useEffect(() => {
    if (clinicalState?.tab4Locked) {
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const v4req = { ...buildTherapyFitV4Request(chart, patientId), active_door: door === 'DOOR_2' ? 2 : 1 };
        const v4Res = await scoreAyeshaTherapyFitV4(v4req);
        const bedsideNames = (Array.isArray(v4Res?.bedside_clinical_drugs) ? v4Res.bedside_clinical_drugs : [])
          .map((d) => d.drug_name || d.drug || d.name)
          .filter(Boolean);
        const compoundNames = [...new Set(['Olaparib', 'Bevacizumab', ...bedsideNames])].slice(0, 8);
        const [admRules, scenRes, r609, match, ...compoundVerdicts] = await Promise.all([
          fetch(`${API_ROOT}/api/v1/therapy-fit/admissibility`).then((r) => (r.ok ? r.json() : { error: `HTTP ${r.status}` })),
          fetch(getAyeshaTherapyFitScenariosUrl()).then((r) => (r.ok ? r.json() : null)),
          rankTrials609({ patient_8d_vector: v4Res?.patient_8d_vector, cancer_type: v4req?.cancer_type }).catch((e) => ({ error: e.message })),
          matchTrials({ patientId, chart, therapyFitResponse: v4Res, topK: 8 }).catch((e) => ({ error: e.message })),
          ...compoundNames.map((name) => evaluateCompoundAdmissibility(name).catch((e) => ({ error: e.message, compound: name }))),
        ]);
        if (!cancelled) {
          setV4(v4Res);
          setAdmissibility(admRules);
          setAdmissibilityVerdicts(compoundVerdicts);
          setScenarios(scenRes);
          setRank609(r609);
          setMatchPatient(match);
        }
      } catch (e) {
        if (!cancelled) setV4({ error: e?.message || String(e) });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [patientId, chart, clinicalState?.tab4Locked, door]);

  if (clinicalState?.tab4Locked) {
    return (
      <Alert severity="error" data-testid="tab4-locked-banner">
        SOLID-TUMOR PLAN PAUSED PENDING HEMATOLOGY CLEARANCE
      </Alert>
    );
  }

  if (loading) return <CircularProgress data-testid="arbiter-tab4-loading" />;

  const bedside = Array.isArray(v4?.bedside_clinical_drugs) ? v4.bedside_clinical_drugs : (v4?.ranked_drugs || []);
  const scen = splitScenarios(scenarios);
  const rankRows = Array.isArray(rank609?.ranked) ? rank609.ranked
    : Array.isArray(rank609?.trials) ? rank609.trials
      : Array.isArray(rank609) ? rank609 : [];
  const matchRows = Array.isArray(matchPatient?.trials) ? matchPatient.trials : [];

  return (
    <Stack spacing={2} data-testid="arbiter-tab4-therapy">
      <Typography variant="h6" fontWeight={800}>Therapy Fit v4 &amp; 609-Trial Ranker</Typography>
      <Typography variant="body2">Active door: {door || 'UNSPECIFIED'}</Typography>
      {v4?.error && <Alert severity="error">{v4.error}</Alert>}

      <Box data-testid="admissibility-panel">
        <Typography variant="subtitle1" fontWeight={700}>Door 1 / Door 2 Admissibility</Typography>
        <Typography variant="body2">Active door: {door || 'UNSPECIFIED'}</Typography>
        <Typography variant="caption" display="block">
          GET /api/v1/therapy-fit/admissibility · artifact: {admissibility?.artifact || 'DATA_UNAVAILABLE'}
        </Typography>
        {admissibility ? (
          <Box component="pre" sx={{ fontSize: '0.7rem', overflow: 'auto', maxHeight: 200 }}>
            {JSON.stringify(admissibility, null, 2)}
          </Box>
        ) : (
          <Typography variant="body2">DATA_UNAVAILABLE</Typography>
        )}
        <Typography variant="caption" display="block" sx={{ mt: 1 }}>
          POST /api/v1/therapy-fit/admissibility compound verdicts
        </Typography>
        {admissibilityVerdicts.map((row, i) => (
          <Typography key={`${i}-${row?.verdict?.drug_query || row?.compound || 'compound'}`} variant="body2" data-testid="admissibility-verdict-row">
            {(row?.verdict?.drug_query || row?.compound || 'compound')}: {row?.verdict?.verdict || row?.error || 'DATA_UNAVAILABLE'}
          </Typography>
        ))}
      </Box>

      <Box data-testid="scenarios-panel">
        <Typography variant="subtitle1" fontWeight={700}>Therapy-fit scenarios</Typography>
        <ScenarioLibrarySection l2Scenarios={scen.l2} l3Scenarios={scen.l3} previewCache={scen.cache} />
      </Box>

      <Suspense fallback={<CircularProgress size={24} />}>
        <Box data-testid="door-state-blacklist-panel">
          <DoorStateBlacklistPanel bundle={v4} />
        </Box>
        <TherapyFitPartitionedDrugPanels response={v4} />
      </Suspense>

      <Box data-testid="gated-drug-detail">
        <Typography variant="subtitle1" fontWeight={700}>Gated drug detail</Typography>
        <Stack direction="row" spacing={1} alignItems="center">
          <TextField
            select
            size="small"
            label="drug"
            value={drugName}
            onChange={(e) => setDrugName(e.target.value)}
            sx={{ minWidth: 220 }}
            inputProps={{ 'data-testid': 'drug-detail-select' }}
          >
            <MenuItem value="">Select bedside drug</MenuItem>
            {bedside.map((d) => {
              const name = d.drug_name || d.drug || d.name;
              return <MenuItem key={name} value={name}>{name}</MenuItem>;
            })}
          </TextField>
          <Button
            size="small"
            variant="outlined"
            data-testid="drug-detail-fetch"
            disabled={!drugName}
            onClick={async () => {
              setDrugError(null);
              try {
                const res = await fetch(buildAyeshaTherapyFitDrugUrl(drugName));
                const body = await res.json();
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                setDrugDetail(body);
              } catch (e) {
                setDrugError(e?.message || String(e));
                setDrugDetail(null);
              }
            }}
          >
            GET /api/ayesha/therapy-fit/drug
          </Button>
        </Stack>
        {drugError && <Alert severity="error">{drugError}</Alert>}
        {drugDetail && (
          <Box component="pre" data-testid="drug-detail-body" sx={{ fontSize: '0.7rem', overflow: 'auto', maxHeight: 200 }}>
            {JSON.stringify(drugDetail, null, 2)}
          </Box>
        )}
      </Box>

      <Suspense fallback={<CircularProgress size={24} />}>
        <ImmunotherapyArbiterPanel />
        <TumorBoardResistanceSlPanel patientChart={chart} v4Result={v4} />
        <MatrixRegimenHazardPanel patientId={patientId} v4Result={v4} />
        <UniversalTrialsRankerPanel patientId={patientId} chart={chart} v4Result={v4} />
      </Suspense>

      <Box data-testid="rank-609-panel">
        <Typography variant="subtitle1" fontWeight={700}>609-Trial Ranker (POST /api/v1/therapy-fit/trials/rank-609)</Typography>
        {rank609?.error && <Alert severity="warning">{rank609.error}</Alert>}
        {rankRows.slice(0, 8).map((t, i) => (
          <Chip key={t.nct_id || t.trial_id || i} label={t.nct_id || t.trial_id || t.title || `rank-${i}`} size="small" sx={{ mr: 0.5, mb: 0.5 }} />
        ))}
        {!rankRows.length && !rank609?.error && <Typography variant="caption">DATA_UNAVAILABLE</Typography>}
      </Box>

      <Box data-testid="match-patient-panel">
        <Typography variant="subtitle1" fontWeight={700}>POST /api/v1/trials/match_patient</Typography>
        {matchPatient?.error && <Alert severity="warning">{matchPatient.error}</Alert>}
        {matchRows.slice(0, 8).map((t, i) => (
          <Chip key={t.nct_id || i} label={t.nct_id || t.title || `match-${i}`} size="small" sx={{ mr: 0.5, mb: 0.5 }} />
        ))}
      </Box>
    </Stack>
  );
}
