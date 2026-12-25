/**
 * Journey therapy-fit defaults.
 * Use comprehensive for GIF/demo captures so SL + full rankings paint.
 */
export const JOURNEY_EFFICACY_MODE =
  import.meta.env.VITE_JOURNEY_EFFICACY_MODE || 'comprehensive';

export const JOURNEY_BUNDLE_QUERY_OPTIONS = {
  staleTime: 5 * 60 * 1000,
  gcTime: 10 * 60 * 1000,
  retry: 1,
  refetchOnWindowFocus: false,
};
