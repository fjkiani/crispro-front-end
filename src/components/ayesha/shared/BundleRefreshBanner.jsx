import React from 'react';
import { Alert } from '@mui/material';

/** Shown while react-query refetches bundle data (profile change or background refresh). */
export default function BundleRefreshBanner({ isFetching, isLoading }) {
  if (!isFetching || isLoading) return null;
  return (
    <Alert severity="info" sx={{ borderRadius: 2 }}>
      Refreshing rankings from the server…
    </Alert>
  );
}