import React, { Suspense, useMemo, useState } from 'react';
import { Alert, Box, Tab, Tabs, Typography } from '@mui/material';
import { useAyeshaProfile } from '../../hooks/ayesha/useAyeshaProfile';
import { useAuth } from '../../context/AuthContext';
import { deriveClinicalState, resolveDisplayMrn } from './deriveClinicalState';
import ArbiterInputsDrawer from './components/ArbiterInputsDrawer';
import './arbiter.css';

const ArbiterTab1Acute = React.lazy(() => import('./tabs/ArbiterTab1Acute'));
const ArbiterTab2Evo2Sl = React.lazy(() => import('./tabs/ArbiterTab2Evo2Sl'));
const ArbiterTab3Mans = React.lazy(() => import('./tabs/ArbiterTab3Mans'));
const ArbiterTab4Therapy = React.lazy(() => import('./tabs/ArbiterTab4Therapy'));

const TAB_LABELS = [
  '1. Acute Emergency & Consult Brief',
  '2. Evo2 & Sequence Disruption',
  '3. BeatAML 2.0 & MANS Matrix',
  '4. Therapy Fit v4 & 609-Trial Ranker',
];

export default function OncologyArbiterPage() {
  const { profile, patient } = useAyeshaProfile();
  const { user, profile: emrProfile } = useAuth();

  const chart = useMemo(() => ({
    ...profile,
    patient_id: patient?.patient_id || 'AK',
    patientId: patient?.patient_id || 'AK',
    biomarkers: profile?.tumor_context?.biomarkers,
    tumor_context: profile?.tumor_context,
    germline: profile?.germline,
    germline_variants: profile?.germline_variants || profile?.germline?.mutations,
    treatment_history: patient?.treatment_history,
    disease: profile?.disease,
  }), [profile, patient]);

  const clinicalState = useMemo(() => deriveClinicalState(chart), [chart]);
  const [tab, setTab] = useState(clinicalState.defaultTab);
  const [mansCache, setMansCache] = useState(null);
  const [mansError, setMansError] = useState(null);

  const displayMrn = resolveDisplayMrn(chart, emrProfile || user);
  const patientId = patient?.patient_id || 'AK';
  const door = clinicalState.door || 'DOOR_1';

  const handleTabChange = (_e, next) => {
    if (next === 3 && clinicalState.tab4Locked) return;
    setTab(next);
  };

  return (
    <Box className="arbiter-shell" data-testid="oncology-arbiter-page">
      <Box className="arbiter-state-bar">
        <Typography variant="overline" color="#9aa7b5">Oncology Arbiter</Typography>
        <Typography variant="h5" fontWeight={900} data-testid="arbiter-display-mrn">
          {displayMrn}
        </Typography>
        {clinicalState.mode === 'STATE_0' ? (
          <Alert severity="error" sx={{ mt: 1 }} data-testid="state-0-banner">
            STATE 0: ACUTE HEME LOCK
          </Alert>
        ) : (
          <Typography variant="body1" sx={{ mt: 1 }} data-testid="door-switcher">
            {door === 'DOOR_2' ? 'DOOR 2 (Platinum-Resistant / Recurrent)' : 'DOOR 1 (Frontline / Platinum-Sensitive)'}
          </Typography>
        )}
      </Box>

      <Tabs
        value={tab}
        onChange={handleTabChange}
        className="arbiter-tabs"
        variant="scrollable"
        scrollButtons="auto"
        sx={{ borderBottom: '1px solid #2a3441', mb: 2 }}
      >
        {TAB_LABELS.map((label, i) => (
          <Tab
            key={label}
            label={i === 3 && clinicalState.tab4Locked ? `${label} (LOCKED)` : label}
            disabled={i === 3 && clinicalState.tab4Locked}
            data-testid={`arbiter-tab-${i}`}
          />
        ))}
      </Tabs>

      {mansError && (
        <Alert severity="error" data-testid="mans-unavailable-alert" sx={{ mb: 2 }}>
          {mansError}
        </Alert>
      )}

      <Box className="arbiter-tab-panel">
        <Suspense fallback={<Typography>Loading tab…</Typography>}>
          {tab === 0 && (
            <ArbiterTab1Acute
              patientId={patientId}
              chart={chart}
              clinicalState={clinicalState}
              onMansLoaded={setMansCache}
              onMansError={setMansError}
            />
          )}
          {tab === 1 && <ArbiterTab2Evo2Sl chart={chart} mansCooperVariants={mansCache?.cooper2026_variants} />}
          {tab === 2 && <ArbiterTab3Mans patientId={patientId} cachedMans={mansCache} />}
          {tab === 3 && (
            <ArbiterTab4Therapy
              patientId={patientId}
              chart={chart}
              clinicalState={clinicalState}
              door={door}
            />
          )}
        </Suspense>
      </Box>

      <ArbiterInputsDrawer
        patientId={patientId}
        chart={chart}
        manifestSha256={mansCache?.manifest_sha256}
      />
    </Box>
  );
}