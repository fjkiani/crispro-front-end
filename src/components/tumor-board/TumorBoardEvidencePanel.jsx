import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { searchAacrEvidence } from '../../lib/patientApi';
import { extractDiagnosisLabel } from './tumorBoardHelpers';
import { fieldSx, PANEL_CARD_SX, PANEL_MUTED, PANEL_SUBTEXT } from './panelTheme';

const COLLECTIONS = [
  { value: 'aacr_2026_units', label: 'AACR 2026 units' },
  { value: 'crispro_sl_pathway_units_v1', label: 'SL / pathway units v1' },
  { value: 'crispro_trials_multivec_v2', label: 'Trials multivec v2' },
];

function topMutatedGenes(chart, limit = 3) {
  const somatic = chart?.tumor_context?.somatic_mutations || chart?.mutations || [];
  const genes = [];
  const seen = new Set();
  for (const m of Array.isArray(somatic) ? somatic : []) {
    const g = m?.gene;
    if (!g || seen.has(g)) continue;
    seen.add(g);
    genes.push(g);
    if (genes.length >= limit) break;
  }
  return genes;
}

function topV4Drug(v4Data) {
  const ranked = v4Data?.ranked_drugs || v4Data?.therapy_fit_v4?.ranked_drugs;
  if (!Array.isArray(ranked) || ranked.length === 0) return '';
  const first = ranked[0];
  return first?.drug_name || first?.drug || first?.name || '';
}

function buildDefaultQuery(defaultQuery, patientChart, v4Data) {
  if (defaultQuery && String(defaultQuery).trim()) return String(defaultQuery).trim();
  const parts = [];
  const dx = extractDiagnosisLabel(patientChart);
  if (dx) parts.push(dx);
  parts.push(...topMutatedGenes(patientChart));
  const drug = topV4Drug(v4Data);
  if (drug) parts.push(drug);
  return parts.filter(Boolean).join(' ');
}

function itemTitle(item) {
  return (
    item?.title ||
    item?.doc_id ||
    item?.talk_id ||
    item?.slug ||
    'Evidence Unit'
  );
}

function itemTargets(item) {
  const t = item?.targets || item?.target_genes || item?.genes;
  if (Array.isArray(t)) return t.join(', ');
  if (typeof t === 'string') return t;
  return item?.target ? String(item.target) : '—';
}

function itemSnippet(item) {
  const text = item?.text || item?.snippet || item?.chunk || item?.content || '';
  if (!text) return '—';
  const s = String(text);
  return s.length > 420 ? `${s.slice(0, 420)}…` : s;
}

export default function TumorBoardEvidencePanel({ patientChart, v4Data, defaultQuery }) {
  const [collection, setCollection] = useState('aacr_2026_units');
  const [query, setQuery] = useState(() => buildDefaultQuery(defaultQuery, patientChart, v4Data));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [items, setItems] = useState([]);
  const patientId = patientChart?.patient_id || patientChart?.patientId || patientChart?.id;
  const collectionBootstrapped = useRef(false);

  const seeded = useMemo(
    () => buildDefaultQuery(defaultQuery, patientChart, v4Data),
    [defaultQuery, patientChart, v4Data],
  );

  const runSearch = useCallback(async (qIn, collectionIn) => {
    const q = String(qIn || '').trim();
    const coll = collectionIn || collection;
    if (!q) {
      setError('Enter a search query.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const body = await searchAacrEvidence({ query: q, collection: coll, top_k: 8 });
      const results = Array.isArray(body?.results)
        ? body.results
        : Array.isArray(body?.items)
          ? body.items
          : [];
      setItems(results);
    } catch (e) {
      setError(e?.message || String(e));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [collection]);

  useEffect(() => {
    setQuery(seeded);
  }, [seeded]);

  // Re-seed + search when patient changes.
  useEffect(() => {
    if (!patientId) return;
    const q = seeded;
    setQuery(q);
    if (q) runSearch(q, collection);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patientId]);

  // Initial mount search.
  useEffect(() => {
    if (seeded) runSearch(seeded, collection);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Collection dropdown → immediate re-fetch.
  useEffect(() => {
    if (!collectionBootstrapped.current) {
      collectionBootstrapped.current = true;
      return;
    }
    runSearch(query || seeded, collection);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collection]);

  return (
    <Card sx={PANEL_CARD_SX}>
      <CardContent>
        <Typography variant="overline" sx={{ color: PANEL_MUTED, letterSpacing: 1.2 }}>
          Evidence vault (RUO)
        </Typography>

        <Stack spacing={2} sx={{ mt: 2 }}>
          <FormControl size="small" sx={{ minWidth: 260, ...fieldSx }}>
            <InputLabel id="tb-evidence-collection">Collection</InputLabel>
            <Select
              labelId="tb-evidence-collection"
              label="Collection"
              value={collection}
              onChange={(e) => setCollection(e.target.value)}
              data-testid="tb-evidence-collection"
            >
              {COLLECTIONS.map((c) => (
                <MenuItem key={c.value} value={c.value}>
                  {c.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <TextField
              fullWidth
              size="small"
              label="Search query"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runSearch(query, collection)}
              sx={fieldSx}
            />
            <Button variant="contained" onClick={() => runSearch(query, collection)} disabled={loading}>
              Search
            </Button>
          </Stack>
        </Stack>

        {loading && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 2 }}>
            <CircularProgress size={22} sx={{ color: PANEL_SUBTEXT }} />
            <Typography variant="body2" sx={{ color: PANEL_SUBTEXT }}>
              Searching…
            </Typography>
          </Box>
        )}
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}

        <Stack spacing={1.5} sx={{ mt: 2 }}>
          {items.map((item, i) => (
            <Box key={item.id || item.doc_id || i} sx={{ p: 1.5, border: '1px solid #1e293b', borderRadius: 1 }}>
              <Typography variant="subtitle2" sx={{ color: '#e2e8f0' }}>
                {itemTitle(item)}
              </Typography>
              <Typography variant="caption" sx={{ color: PANEL_SUBTEXT, display: 'block' }}>
                Score: {item.score != null ? item.score : '—'} · Targets: {itemTargets(item)}
                {item.ingest_tier != null ? ` · Tier: ${item.ingest_tier}` : ''}
              </Typography>
              <Typography variant="body2" sx={{ mt: 1, color: PANEL_SUBTEXT, fontSize: '0.85rem' }}>
                {itemSnippet(item)}
              </Typography>
            </Box>
          ))}
          {!loading && items.length === 0 && !error && (
            <Typography variant="body2" sx={{ color: PANEL_SUBTEXT }}>
              No results yet. Run a search.
            </Typography>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
