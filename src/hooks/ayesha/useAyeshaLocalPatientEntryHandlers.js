import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  loadCA125History,
  saveCA125History,
  saveHRD,
} from '../../lib/ayeshaLocalPatientOverrides';

/**
 * Persist Phase 1/2 local entries and bust therapy-fit + tumor-board caches.
 */
export function useAyeshaLocalPatientEntryHandlers() {
  const queryClient = useQueryClient();

  const bumpBundleQueries = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['ayesha-therapy-fit-strict'] });
    queryClient.invalidateQueries({ queryKey: ['tumor-board-bundle'] });
    queryClient.invalidateQueries({ queryKey: ['drug-detail'] });
  }, [queryClient]);

  const onCA125Save = useCallback((entry) => {
    const next = [...loadCA125History(), entry];
    saveCA125History(next);
    bumpBundleQueries();
  }, [bumpBundleQueries]);

  const onHRDSave = useCallback((entry) => {
    saveHRD(entry);
    bumpBundleQueries();
  }, [bumpBundleQueries]);

  return { onCA125Save, onHRDSave };
}