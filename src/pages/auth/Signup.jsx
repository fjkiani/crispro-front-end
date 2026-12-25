import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

/** Clerk disabled — signup routes to AK demo login. */
export default function Signup() {
  const navigate = useNavigate();
  useEffect(() => {
    navigate('/login', { replace: true });
  }, [navigate]);
  return null;
}