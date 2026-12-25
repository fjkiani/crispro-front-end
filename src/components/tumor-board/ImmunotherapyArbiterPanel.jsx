import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { scoreImmunotherapyArbiter } from '../../lib/patientApi';
import { PANEL_CARD_SX, PANEL_MUTED, PANEL_SUBTEXT, fieldSx } from './panelTheme';

const SPECIMENS = [
  { value: 'ici_tumor_biopsy', label: 'ICI tumor biopsy' },
  { value: 'cart_infusion_bag', label: 'CAR-T infusion bag' },
  { value: 'cart_in_vivo_blood', label: 'CAR-T in-vivo blood' },
];

const num = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/**
 * Three-compartment CAR-T & ICI Immunotherapy Arbiter (Tab 6).
 * Frozen contract v3 specimen modes — displays only backend-returned fields.
 */
export default function ImmunotherapyArbiterPanel() {
  const [specimen, setSpecimen] = useState('ici_tumor_biopsy');
  const [iciMode, setIciMode] = useState('single_cell');
  const [fields, setFields] = useState({
    n_TCF7_positive: '12',
    n_TOX_positive: '4',
    context: 'pan_solid_ici',
    CD8A: '1.2',
    GZMB: '0.8',
    IFNG: '0.6',
    TCF7: '1.1',
    TOX: '0.4',
    bag_gate: 'literal_CD8',
    n_CD8: '1e8',
    M_ratio: '0.35',
    M_expr: '1.0',
    f_cyto_marker: '0.4',
    n_memory: '0.25',
    n_cyto: '0.3',
    n_exhausted: '0.2',
    log_baseline_spd: '3.2',
    prior_regimens: '2',
    cyto_absent: '0',
    prior_autologous_transplant: '0',
    load_ZNF683: '0.5',
    load_GNLY: '0.4',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const setField = (k, v) => setFields((prev) => ({ ...prev, [k]: v }));

  const buildPayload = () => {
    if (specimen === 'ici_tumor_biopsy') {
      if (iciMode === 'single_cell') {
        return {
          specimen,
          mode: 'single_cell',
          n_TCF7_positive: num(fields.n_TCF7_positive),
          n_TOX_positive: num(fields.n_TOX_positive),
        };
      }
      return {
        specimen,
        mode: 'bulk',
        context: fields.context,
        expression: {
          CD8A: num(fields.CD8A),
          GZMB: num(fields.GZMB),
          IFNG: num(fields.IFNG),
          TCF7: num(fields.TCF7),
          TOX: num(fields.TOX),
        },
      };
    }
    if (specimen === 'cart_infusion_bag') {
      return {
        specimen,
        bag_gate: fields.bag_gate || 'literal_CD8',
        n_CD8: num(fields.n_CD8),
        M_ratio: num(fields.M_ratio),
        M_expr: num(fields.M_expr),
        f_cyto_marker: num(fields.f_cyto_marker),
        n_memory: num(fields.n_memory),
        n_cyto: num(fields.n_cyto),
        n_exhausted: num(fields.n_exhausted),
      };
    }
    return {
      specimen,
      log_baseline_spd: num(fields.log_baseline_spd),
      prior_regimens: num(fields.prior_regimens),
      cyto_absent: num(fields.cyto_absent),
      prior_autologous_transplant: num(fields.prior_autologous_transplant),
      load_ZNF683: num(fields.load_ZNF683),
      load_GNLY: num(fields.load_GNLY),
    };
  };

  const evaluate = async () => {
    setLoading(true);
    setError(null);
    try {
      const body = await scoreImmunotherapyArbiter(buildPayload());
      setResult(body);
    } catch (e) {
      setError(e?.message || String(e));
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const renderResult = () => {
    if (!result) return null;
    const keys = Object.keys(result).filter((k) => k !== 'ruo_disclaimer' && k !== 'ruo');
    return (
      <Box sx={{ mt: 2 }}>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
          {result.TCF7_TOX_count_ratio != null && (
            <Chip color="primary" label={`TCF7_TOX_count_ratio: ${result.TCF7_TOX_count_ratio}`} />
          )}
          {result.Bag_Index_1 != null && <Chip label={`Bag_Index_1: ${result.Bag_Index_1}`} />}
          {result.Bag_Index_2 != null && <Chip label={`Bag_Index_2: ${result.Bag_Index_2}`} />}
          {result.Bag_Index_3 != null && <Chip label={`Bag_Index_3: ${result.Bag_Index_3}`} />}
          {result.Bag_low_cyto != null && <Chip color="warning" label={`Bag_low_cyto: ${String(result.Bag_low_cyto)}`} />}
          {result.risk_flag != null && <Chip color="error" label={`risk_flag: ${String(result.risk_flag)}`} />}
          {result.probability != null && <Chip color="success" label={`probability: ${result.probability}`} />}
          {result.model_name && <Chip variant="outlined" label={result.model_name} />}
        </Stack>
        {result.formula && (
          <Typography variant="caption" sx={{ color: PANEL_SUBTEXT, display: 'block', mb: 1 }}>
            formula: {result.formula}
          </Typography>
        )}
        {Array.isArray(result.feature_order) && (
          <Typography variant="caption" sx={{ color: PANEL_SUBTEXT, display: 'block', mb: 1 }}>
            feature_order: {result.feature_order.join(', ')}
          </Typography>
        )}
        <Box
          component="pre"
          sx={{
            bgcolor: '#020617',
            p: 1.5,
            borderRadius: 1,
            overflow: 'auto',
            fontSize: '0.7rem',
            color: '#cbd5e1',
            maxHeight: 240,
          }}
        >
          {JSON.stringify(
            Object.fromEntries(keys.map((k) => [k, result[k]])),
            null,
            2,
          )}
        </Box>
        {(result.ruo_disclaimer || result.ruo) && (
          <Alert severity="info" sx={{ mt: 1.5 }}>
            {result.ruo_disclaimer || 'Research Use Only (RUO).'}
          </Alert>
        )}
      </Box>
    );
  };

  return (
    <Box data-testid="immunotherapy-arbiter-panel" sx={{ ...PANEL_CARD_SX, p: 2 }}>
      <Typography variant="overline" sx={{ color: PANEL_MUTED, letterSpacing: 1.2 }}>
        IO &amp; CAR-T Arbiter · 3-compartment (RUO)
      </Typography>
      <Typography variant="body2" sx={{ color: PANEL_SUBTEXT, mb: 2 }}>
        Live <code>/api/immunotherapy/arbiter/score</code> — frozen contract v3.
      </Typography>

      <Stack spacing={2}>
        <TextField
          select
          size="small"
          label="Specimen"
          value={specimen}
          onChange={(e) => setSpecimen(e.target.value)}
          sx={fieldSx}
        >
          {SPECIMENS.map((s) => (
            <MenuItem key={s.value} value={s.value}>{s.label}</MenuItem>
          ))}
        </TextField>

        {specimen === 'ici_tumor_biopsy' && (
          <>
            <TextField
              select
              size="small"
              label="Mode"
              value={iciMode}
              onChange={(e) => setIciMode(e.target.value)}
              sx={fieldSx}
            >
              <MenuItem value="single_cell">single_cell</MenuItem>
              <MenuItem value="bulk">bulk</MenuItem>
            </TextField>
            {iciMode === 'single_cell' ? (
              <Stack direction="row" spacing={1}>
                <TextField size="small" label="n_TCF7_positive" value={fields.n_TCF7_positive} onChange={(e) => setField('n_TCF7_positive', e.target.value)} sx={fieldSx} />
                <TextField size="small" label="n_TOX_positive" value={fields.n_TOX_positive} onChange={(e) => setField('n_TOX_positive', e.target.value)} sx={fieldSx} />
              </Stack>
            ) : (
              <>
                <TextField
                  select
                  size="small"
                  label="context"
                  value={fields.context}
                  onChange={(e) => setField('context', e.target.value)}
                  sx={fieldSx}
                >
                  <MenuItem value="melanoma_ici">melanoma_ici</MenuItem>
                  <MenuItem value="pan_solid_ici">pan_solid_ici</MenuItem>
                </TextField>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  {['CD8A', 'GZMB', 'IFNG', 'TCF7', 'TOX'].map((k) => (
                    <TextField key={k} size="small" label={k} value={fields[k]} onChange={(e) => setField(k, e.target.value)} sx={{ ...fieldSx, width: 110 }} />
                  ))}
                </Stack>
              </>
            )}
          </>
        )}

        {specimen === 'cart_infusion_bag' && (
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {['n_CD8', 'M_ratio', 'M_expr', 'f_cyto_marker', 'n_memory', 'n_cyto', 'n_exhausted'].map((k) => (
              <TextField key={k} size="small" label={k} value={fields[k]} onChange={(e) => setField(k, e.target.value)} sx={{ ...fieldSx, width: 130 }} />
            ))}
          </Stack>
        )}

        {specimen === 'cart_in_vivo_blood' && (
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {['log_baseline_spd', 'prior_regimens', 'cyto_absent', 'prior_autologous_transplant', 'load_ZNF683', 'load_GNLY'].map((k) => (
              <TextField key={k} size="small" label={k} value={fields[k]} onChange={(e) => setField(k, e.target.value)} sx={{ ...fieldSx, width: 160 }} />
            ))}
          </Stack>
        )}

        <Button variant="contained" onClick={evaluate} disabled={loading}>
          Evaluate Compartment (RUO)
        </Button>
        {loading && <CircularProgress size={28} />}
        {error && <Alert severity="error">{error}</Alert>}
        {renderResult()}
      </Stack>
    </Box>
  );
}
