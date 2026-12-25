import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { SimpleLoginCard } from '../../components/auth';
import {
  saveToStorage,
  SESSION_KEYS,
} from '../../utils/sessionPersistence';

/** Patient AK demo — Clerk disabled; fields pre-filled on load. */
const AK_DEMO_EMAIL = 'ak@ak.com';
const AK_DEMO_PASSWORD = '786';

function isAkDemoEmail(email) {
  const e = String(email || '').toLowerCase();
  return e === AK_DEMO_EMAIL || e === 'ak@aol.com';
}

function writeAkMockSession(email) {
  const mockSession = {
    access_token: `mock-token-${Date.now()}-ak`,
    refresh_token: `mock-refresh-${Date.now()}`,
    expires_in: 7 * 24 * 60 * 60,
    expires_at: Date.now() + 7 * 24 * 60 * 60 * 1000,
    token_type: 'bearer',
    user: {
      id: 'mock_user_001',
      email,
      user_metadata: { email, role: 'patient' },
      role: 'patient',
    },
  };
  saveToStorage(SESSION_KEYS.AUTH_SESSION, mockSession);
  localStorage.setItem(
    `user_profile_${email}`,
    JSON.stringify({
      user_id: 'mock_user_001',
      email,
      role: 'patient',
      full_name: 'Ayesha K.',
      is_mock: true,
    }),
  );
  return mockSession;
}

const Login = () => {
  const [email, setEmail] = useState(AK_DEMO_EMAIL);
  const [password, setPassword] = useState(AK_DEMO_PASSWORD);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [autoTried, setAutoTried] = useState(false);
  const { signIn, profile, authenticated, profileLoading, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const completeAkLogin = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      if (isAkDemoEmail(email)) {
        writeAkMockSession(email);
        await refreshProfile?.();
        window.location.href = '/ayesha-trials';
        return;
      }
      const { data, error: signInError } = await signIn(email, password);
      if (signInError) {
        setError(signInError.message || 'Login failed');
        setLoading(false);
        return;
      }
      if (data?.user) {
        setLoading(false);
      }
    } catch (err) {
      setError(err.message || 'An unexpected error occurred');
      setLoading(false);
    }
  }, [email, password, refreshProfile, signIn]);

  useEffect(() => {
    if (authenticated && !profileLoading) {
      const go = () => {
        const intendedPath = new URLSearchParams(window.location.search).get('redirect');
        const isPatient = profile?.role === 'patient';
        if (isPatient) {
          navigate('/ayesha-trials', { replace: true });
        } else if (intendedPath) {
          navigate(intendedPath, { replace: true });
        } else {
          navigate('/home', { replace: true });
        }
      };
      if (profile) {
        go();
      } else {
        const timeout = setTimeout(go, 1500);
        return () => clearTimeout(timeout);
      }
    }
  }, [authenticated, profile, profileLoading, navigate]);

  useEffect(() => {
    if (authenticated || autoTried || profileLoading) return;
    setAutoTried(true);
    completeAkLogin();
  }, [authenticated, autoTried, profileLoading, completeAkLogin]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    await completeAkLogin();
  };

  if (authenticated && profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto" />
          <p className="mt-4 text-gray-600">Loading your profile...</p>
        </div>
      </div>
    );
  }

  return (
    <SimpleLoginCard
      email={email}
      password={password}
      error={error}
      loading={loading}
      onEmailChange={setEmail}
      onPasswordChange={setPassword}
      onSubmit={handleSubmit}
      onSignupClick={() => navigate('/signup')}
      onForgotPasswordClick={() => navigate('/forgot-password')}
    />
  );
};

export default Login;