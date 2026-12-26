/**
 * Patient Persona Routes
 * 
 * Patient-facing routes for personal health data and care plans
 */

import React, { Suspense } from 'react';
import { Route, Navigate } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import PatientRoute from '../components/auth/PatientRoute';
import PersonaRoute from '../components/auth/PersonaRoute';

const RouteFallback = () => (
  <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
    <CircularProgress />
  </Box>
);

const withSuspense = (LazyEl) => (
  <Suspense fallback={<RouteFallback />}>
    <LazyEl />
  </Suspense>
);
import AyeshaCompleteCare from '../pages/AyeshaCompleteCare';
import AyeshaTrialsOnly from '../pages/ayesha/AyeshaTrialsOnly';
import AyeshaTrialExplorer from '../pages/ayesha/AyeshaTrialExplorer';
import AyeshaDossierBrowser from '../pages/AyeshaDossierBrowser';
import AyeshaDossierDetail from '../pages/AyeshaDossierDetail';
import AyeshaPatientDashboard from '../pages/ayesha/AyeshaPatientDashboard';
import AyeshaTwinDemo from '../pages/ayesha/AyeshaTwinDemo';
import ResistanceLab from '../pages/ayesha/ResistanceLab';
import BiomarkerIntelligencePage from '../pages/ayesha/BiomarkerIntelligencePage';
import PrognosisSentinel from '../pages/ayesha/PrognosisSentinel';
import AyeshaWeaponCompatibility from '../pages/ayesha/AyeshaWeaponCompatibility';
import AyeshaTestsUnlocks from '../pages/ayesha/AyeshaTestsUnlocks';
import AyeshaHolisticScoring from '../pages/ayesha/AyeshaHolisticScoring';
import PatientStrategyBoard from '../pages/ayesha/PatientStrategyBoard';
import TumorBoardV3 from '../pages/ayesha/TumorBoardV3';
import TestsPage from '../pages/ayesha/TestsPage';
import PostDebulkingMRD from '../pages/ayesha/PostDebulkingMRD';
import TrialReplaySandbox from '../components/ayesha/simulator/TrialReplaySandbox';
import PatientDashboard from '../pages/PatientDashboard';
import PatientProfile from '../pages/PatientProfile';
import PatientSettings from '../pages/PatientSettings';
import PatientOnboarding from '../pages/PatientOnboarding';
const OncologyArbiterPage = React.lazy(() => import('../pages/arbiter/OncologyArbiterPage'));
const Phase1Profile = React.lazy(() => import('../pages/ayesha/phases/Phase1Profile'));
const Phase2Tests = React.lazy(() => import('../pages/ayesha/phases/Phase2Tests'));
const Phase3Treatment = React.lazy(() => import('../pages/ayesha/phases/Phase3Treatment'));
const Phase4Monitoring = React.lazy(() => import('../pages/ayesha/phases/Phase4Monitoring'));
const Phase5Resistance = React.lazy(() => import('../pages/ayesha/phases/Phase5Resistance'));
const Phase6Board = React.lazy(() => import('../pages/ayesha/phases/Phase6Board'));
const DrugDetailPage = React.lazy(() => import('../pages/ayesha/phases/DrugDetailPage'));
const TestDetailPage = React.lazy(() => import('../pages/ayesha/phases/TestDetailPage'));
const RepurposingArsenalPage = React.lazy(() => import('../pages/ayesha/phases/RepurposingArsenalPage'));
const ArsenalDrugDetailPage = React.lazy(() => import('../pages/ayesha/phases/ArsenalDrugDetailPage'));
import IOHarmPreventionDemo from '../pages/ayesha/IOHarmPreventionDemo';
import PatientKnowledgeBase from '../pages/PatientKnowledgeBase';

/**
 * Patient Routes - Patient Persona Access
 * 
 * TIER 2: Patient-facing features
 */
export const patientRoutes = [
  // Patient Dashboard
  <Route
    key="patient-dashboard"
    path="/patient/dashboard"
    element={
      <PatientRoute>
        <PatientDashboard />
      </PatientRoute>
    }
  />,

  // Patient Profile & Settings
  <Route
    key="patient-profile"
    path="/patient/profile"
    element={
      <PersonaRoute allowedPersonas={['patient', 'oncologist']}>
        <PatientProfile />
      </PersonaRoute>
    }
  />,
  <Route
    key="patient-onboarding"
    path="/patient/onboarding"
    element={
      <PersonaRoute allowedPersonas={['patient', 'oncologist']}>
        <PatientOnboarding />
      </PersonaRoute>
    }
  />,
  <Route
    key="patient-settings"
    path="/patient/settings"
    element={
      <PatientRoute>
        <PatientSettings />
      </PatientRoute>
    }
  />,
  // Patient Knowledge Base
  <Route
    key="patient-knowledge-base"
    path="/patient/knowledge-base"
    element={
      <PatientRoute>
        <PatientKnowledgeBase />
      </PatientRoute>
    }
  />,
  <Route
    key="patient-knowledge-base-id"
    path="/patient/knowledge-base/:patientId"
    element={
      <PatientRoute>
        <PatientKnowledgeBase />
      </PatientRoute>
    }
  />,
  // Ayesha Patient Dashboard - Main landing page
  <Route
    key="ayesha-dashboard"
    path="/ayesha"
    element={
      <PatientRoute>
        <AyeshaPatientDashboard />
      </PatientRoute>
    }
  />,
  <Route
    key="ayesha-dashboard-alt"
    path="/ayesha/dashboard"
    element={
      <PatientRoute>
        <AyeshaPatientDashboard />
      </PatientRoute>
    }
  />,

  // Ayesha Complete Care - Patient view
  <Route
    key="ayesha-complete-care"
    path="/ayesha-complete-care"
    element={
      <PatientRoute>
        <AyeshaCompleteCare />
      </PatientRoute>
    }
  />,

  // Ayesha 360° Dashboard
  <Route
    key="ayesha-trials"
    path="/ayesha-trials"
    element={
      <PatientRoute>
        <AyeshaTrialExplorer />
      </PatientRoute>
    }
  />,

  // Ayesha Full Trials List
  <Route
    key="ayesha-trials-full"
    path="/ayesha/trials-full"
    element={
      <PatientRoute>
        <AyeshaTrialsOnly />
      </PatientRoute>
    }
  />,

  // Ayesha Dossiers - Patient dossier view
  <Route
    key="ayesha-dossiers"
    path="/ayesha-dossiers"
    element={<AyeshaDossierBrowser />}
  />,
  <Route
    key="ayesha-dossiers-detail"
    path="/ayesha-dossiers/:nct_id"
    element={<AyeshaDossierDetail />}
  />,

  // Ayesha Digital Twin - Mechanistic biology analysis
  <Route
    key="ayesha-digital-twin"
    path="/ayesha-digital-twin"
    element={
      <PatientRoute>
        <AyeshaTwinDemo />
      </PatientRoute>
    }
  />,
  // Also support the demo route for backward compatibility
  <Route
    key="ayesha-twin-demo"
    path="/ayesha-twin-demo"
    element={
      <PatientRoute>
        <AyeshaTwinDemo />
      </PatientRoute>
    }
  />,
  // Ayesha Resistance Lab - "Glass Box" Simulator
  <Route
    key="ayesha-resistance-lab"
    path="/resistance-lab"
    element={
      <PatientRoute>
        <ResistanceLab />
      </PatientRoute>
    }
  />,
  <Route
    key="ayesha-therapy-fit"
    path="/ayesha/therapy-fit"
    element={
      <PatientRoute>
        <AyeshaWeaponCompatibility />
      </PatientRoute>
    }
  />,
  <Route
    key="ayesha-sandbox"
    path="/ayesha/sandbox"
    element={
      <PatientRoute>
        <TrialReplaySandbox />
      </PatientRoute>
    }
  />
  ,
  <Route
    key="ayesha-tumor-board"
    path="/ayesha/tumor-board"
    element={
      <PatientRoute>
        <PatientStrategyBoard />
      </PatientRoute>
    }
  />
  ,
  <Route
    key="ayesha-tumor-board-v3"
    path="/ayesha/tumor-board/v3"
    element={
      <PatientRoute>
        <TumorBoardV3 />
      </PatientRoute>
    }
  />
  ,
  <Route
    key="ayesha-holistic-scoring"
    path="/ayesha/holistic-scoring"
    element={
      <PatientRoute>
        <AyeshaHolisticScoring />
      </PatientRoute>
    }
  />,
  <Route
    key="ayesha-tests-unlocks"
    path="/ayesha/tests"
    element={
      <PatientRoute>
        <TestsPage />
      </PatientRoute>
    }
  />
  ,
  <Route
    key="ayesha-tests-unlocks-legacy"
    path="/ayesha/tests-unlocks"
    element={
      <PatientRoute>
        <AyeshaTestsUnlocks />
      </PatientRoute>
    }
  />,
  <Route
    key="ayesha-biomarker-intelligence"
    path="/ayesha/biomarker-intelligence"
    element={
      <PatientRoute>
        <BiomarkerIntelligencePage />
      </PatientRoute>
    }
  />,
  <Route
    key="ayesha-prognosis-sentinel"
    path="/ayesha/prognosis-sentinel"
    element={
      <PatientRoute>
        <PrognosisSentinel />
      </PatientRoute>
    }
  />,

  // IO Harm Prevention Demo
  <Route
    key="ayesha-io-harm-demo"
    path="/ayesha/io-harm-demo"
    element={
      <PatientRoute>
        <IOHarmPreventionDemo />
      </PatientRoute>
    }
  />,

  // ══════════════════════════════════════════════════════════════════════
  // 6-Phase Patient Journey Routes
  // ══════════════════════════════════════════════════════════════════════
  <Route
    key="oncology-arbiter"
    path="/arbiter"
    element={<PatientRoute>{withSuspense(OncologyArbiterPage)}</PatientRoute>}
  />,
  <Route key="journey-profile" path="/ayesha/journey/profile" element={<Navigate to="/arbiter" replace />} />,
  <Route key="journey-tests" path="/ayesha/journey/tests" element={<PatientRoute>{withSuspense(Phase2Tests)}</PatientRoute>} />,
  <Route key="journey-treatment" path="/ayesha/journey/treatment" element={<PatientRoute>{withSuspense(Phase3Treatment)}</PatientRoute>} />,
  <Route key="journey-monitoring" path="/ayesha/journey/monitoring" element={<PatientRoute>{withSuspense(Phase4Monitoring)}</PatientRoute>} />,
  <Route key="journey-resistance" path="/ayesha/journey/resistance" element={<PatientRoute>{withSuspense(Phase5Resistance)}</PatientRoute>} />,
  <Route key="journey-board" path="/ayesha/journey/board" element={<PatientRoute>{withSuspense(Phase6Board)}</PatientRoute>} />,
  <Route key="journey-drug-detail" path="/ayesha/journey/drug/:slug" element={<PatientRoute>{withSuspense(DrugDetailPage)}</PatientRoute>} />,
  <Route key="journey-test-detail" path="/ayesha/journey/test/:slug" element={<PatientRoute>{withSuspense(TestDetailPage)}</PatientRoute>} />,
  <Route key="journey-monitor-detail" path="/ayesha/journey/monitor/:slug" element={<PatientRoute>{withSuspense(TestDetailPage)}</PatientRoute>} />,
  <Route key="journey-repurposing-arsenal" path="/ayesha/journey/repurposing-arsenal" element={<PatientRoute>{withSuspense(RepurposingArsenalPage)}</PatientRoute>} />,
  <Route key="journey-arsenal-detail" path="/ayesha/journey/arsenal/:slug" element={<PatientRoute>{withSuspense(ArsenalDrugDetailPage)}</PatientRoute>} />,
  <Route key="journey-biomarker" path="/ayesha/journey/biomarker" element={<PatientRoute><BiomarkerIntelligencePage /></PatientRoute>} />,
  <Route key="journey-prognosis" path="/ayesha/journey/prognosis" element={<PatientRoute><PrognosisSentinel /></PatientRoute>} />,
  <Route key="journey-post-debulking" path="/ayesha/journey/post-debulking" element={<PatientRoute><PostDebulkingMRD /></PatientRoute>} />,
  <Route key="post-debulking-legacy" path="/ayesha/post-debulking" element={<PatientRoute><PostDebulkingMRD /></PatientRoute>} />,
  // Redirect /ayesha/journey to Phase 1
  <Route key="journey-root" path="/ayesha/journey" element={<Navigate to="/ayesha/journey/profile" replace />} />,
];
