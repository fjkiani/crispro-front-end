import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAyeshaTrials } from '../useAyeshaTrials';

function Probe({ bundle }) {
  const q = useAyeshaTrials({ bundle, autoFetch: true });
  return <div data-testid="trials-status">{q.isLoading ? 'loading' : 'done'}</div>;
}

describe('useAyeshaTrials location_state omit', () => {
  let fetchSpy;

  beforeEach(() => {
    fetchSpy = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ trials: [] }),
      text: async () => '{"trials":[]}',
    }));
    global.fetch = fetchSpy;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('omits location_state when tumor_context location_state/state is null or empty', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <Probe
          bundle={{
            patient_context: {
              tumor_context: { stage: 'IVB', location_state: null, state: '' },
            },
            levels: { L1: { efficacy: { pathway_scores: {} } } },
          }}
        />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    const body = JSON.parse(fetchSpy.mock.calls[0][1].body);
    expect(Object.prototype.hasOwnProperty.call(body, 'location_state')).toBe(false);
  });
});
