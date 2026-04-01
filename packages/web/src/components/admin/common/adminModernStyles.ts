import { alpha } from '@mui/material/styles';

const baseInk = '#0f172a';
const baseBorder = '#1f2937';
const baseBg = '#ffffff';
const accentBlue = '#1d4ed8';
const accentCyan = '#0ea5e9';

export const adminPageShellSx = {
  p: { xs: 1.25, md: 2 },
  borderRadius: 4,
  background: `radial-gradient(circle at top right, ${alpha(accentCyan, 0.12)} 0%, ${alpha(baseBg, 0)} 52%), linear-gradient(180deg, ${alpha('#f8fafc', 0.96)} 0%, ${alpha(baseBg, 0.98)} 100%)`,
};

export const adminHeroPaperSx = {
  mb: 2,
  px: { xs: 2, md: 3 },
  py: { xs: 2, md: 2.5 },
  borderRadius: 3,
  border: '1px solid',
  borderColor: alpha(baseBorder, 0.1),
  background: `linear-gradient(135deg, ${alpha(baseInk, 0.96)} 0%, ${alpha(accentBlue, 0.9)} 52%, ${alpha(accentCyan, 0.86)} 100%)`,
  boxShadow: `0 12px 32px ${alpha(baseInk, 0.22)}`,
};

export const adminHeroEyebrowSx = {
  color: alpha(baseBg, 0.8),
  letterSpacing: 1.5,
  fontWeight: 700,
};

export const adminHeroTitleSx = {
  color: baseBg,
  fontWeight: 700,
  lineHeight: 1.2,
};

export const adminHeroSubtitleSx = {
  color: alpha(baseBg, 0.86),
  mt: 0.5,
};

export const adminHeroBadgeSx = {
  color: baseBg,
  borderColor: alpha(baseBg, 0.45),
  backgroundColor: alpha(baseBg, 0.12),
  fontWeight: 600,
};

export const adminPanelPaperSx = {
  p: 2,
  mb: 2,
  borderRadius: 3,
  border: '1px solid',
  borderColor: alpha(baseBorder, 0.1),
  backgroundColor: alpha(baseBg, 0.96),
};

export const adminTableSurfaceSx = {
  borderRadius: 3,
  border: '1px solid',
  borderColor: alpha(baseBorder, 0.1),
  backgroundColor: alpha(baseBg, 0.98),
  boxShadow: `0 10px 24px ${alpha(baseInk, 0.06)}`,
};

export const adminTableHeaderRowSx = {
  backgroundColor: alpha('#f1f5f9', 0.72),
};

export const adminSelectSx = {
  borderRadius: 2,
  backgroundColor: alpha('#f8fafc', 0.8),
};

export const adminLoadingPaperSx = {
  p: 4,
  borderRadius: 3,
  border: '1px solid',
  borderColor: alpha(baseBorder, 0.1),
  display: 'flex',
  justifyContent: 'center',
};

export const adminScorecardSurfaceSx = {
  p: { xs: 1.5, md: 2 },
  borderRadius: 3,
  border: '1px solid',
  borderColor: alpha(baseBorder, 0.12),
  backgroundColor: alpha(baseBg, 0.98),
  boxShadow: `0 10px 24px ${alpha(baseInk, 0.06)}`,
};

export const adminInnerTableSx = {
  borderRadius: 2,
  border: '1px solid',
  borderColor: alpha(baseBorder, 0.08),
  overflowX: 'auto',
};

export const adminInnerTableHeadSx = {
  backgroundColor: alpha('#f8fafc', 0.9),
};
