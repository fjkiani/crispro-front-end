/** Shared Molecular Tumor Board panel chrome (dark workbench). */
export const PANEL_CARD_SX = {
  bgcolor: '#0f172a',
  color: '#e2e8f0',
  border: '1px solid #1e293b',
  borderRadius: 3,
};

export const PANEL_SUBTEXT = '#94a3b8';
export const PANEL_MUTED = '#64748b';

export const fieldSx = {
  '& .MuiInputBase-root': { color: '#e2e8f0' },
  '& .MuiInputLabel-root': { color: PANEL_SUBTEXT },
  '& .MuiOutlinedInput-notchedOutline': { borderColor: '#1e293b' },
  '& .MuiFormHelperText-root': { color: PANEL_MUTED },
};