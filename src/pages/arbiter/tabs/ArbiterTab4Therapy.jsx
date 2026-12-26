import React, { useEffect, useState } from 'react';
import { Alert, Box, CircularProgress, Stack, Typography } from '@mui/material';
import TherapyFitPartitionedDrugPanels from '../../../components/therapy-fit/TherapyFitPartitionedDrugPanels';
import DoorStateBlacklistPanel from '../../../components/therapy-fit/DoorStateBlacklistPanel';
import { ImmunotherapyArbiterPanel, MatrixRegimenHazardPanel, TumorBoardResistanceSlPanel, UniversalTrialsRankerPanel } from '../../../components/tumor-board';
import {
  buildMatchPatientRequest,
  buildTherapyFitV4Request,
  evaluateCompoundAdmissibility,
  matchTrials,
  predictPatientResistance,
  rankTrials609,
  scoreAyeshaTherapyFitV4,
} from '../../../lib/patientApi';
import { evaluatePatientRegimenHazard } from '../../../lib/tumorBoardApi';
import { getAyeshaTherapyFitScenariosUrl } from '../../../utils/ayeshaApi';
import { API_ROOT } from '../../../lib/apiConfig';

export default function ArbiterTab4Therapy({ patientId, chart, clinicalState, door }) {
  const [loading, setLoading] = useState(true);
  const [v4, setV4] = useState(null);
  const [scenarios, setScenarios] = useState(null);
  const [admissibility, setAdmissibility] = useState(null);
  const [rank609, setRank609] = useState(null);
  const [matchPatient, setMatchPatient] = useState(null);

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
        const [adm, scenRes, r609, match] = await Promise.all([
          evaluateCompoundAdmissibility(v4req),
          fetch(getAyeshaTherapyFitScenariosUrl()).then((r) => (r.ok ? r.json() : null)),
          rankTrials609({ patient_8d_vector: v4Res?.patient_8d_vector, cancer_type: v4req?.cancer_type }).catch(() => null),
          matchTrials(buildMatchPatientRequest(chart, { topK: 8 })),
        ]);
        await predictPatientResistance(chart);
        await evaluatePatientRegimenHazard(patientId, { drugNames: [] });
        await fetch(`${API_ROOT}/api/immunotherapy/arbiter/score`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pd_l1_cps: chart?.biomarkers?.pd_l1_cps ?? chart?.tumor_context?.biomarkers?.pd_l1_cps,
            cancer_type: chart?.disease?.type,
          }),
        });
        if (!cancelled) {
          setV4(v4Res);
          setAdmissibility(adm);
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

  return (
    <Stack spacing={2} data-testid="arbiter-tab4-therapy">
      <Typography variant="h6" fontWeight={800}>Therapy Fit v4 &amp; 609-Trial Ranker</Typography>
      <Typography variant="body2">Active door: {door || 'UNSPECIFIED'}</Typography>
      {v4?.error && <Alert severity="error">{v4.error}</Alert>}
      <DoorStateBlacklistPanel bundle={v4} />
      <TherapyFitPartitionedDrugPanels response={v4} />
      <ImmunotherapyArbiterPanel />
      <TumorBoardResistanceSlPanel patientChart={chart} v4Result={v4} />
      <MatrixRegimenHazardPanel patientId={patientId} v4Result={v4} />
      <UniversalTrialsRankerPanel patientId={patientId} chart={chart} v4Result={v4} />
      <Box>
        <Typography variant="caption">admissibility: {admissibility ? 'loaded' : '—'} scenarios: {scenarios ? 'loaded' : '—'}</Typography>
      </Box>
    </Stack>
  );
}