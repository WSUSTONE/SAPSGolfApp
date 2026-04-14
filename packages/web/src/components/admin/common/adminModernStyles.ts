import { alpha, Theme } from '@mui/material/styles';

// Theme-aware color helpers
const getBaseInk = (theme: Theme) => theme.palette.mode === 'dark' ? '#0f172a' : '#0f172a';
const getBaseBorder = (theme: Theme) => theme.palette.mode === 'dark' ? '#334155' : '#1f2937';
const getBaseBg = (theme: Theme) => theme.palette.mode === 'dark' ? '#0f172a' : '#ffffff';
const getCardBg = (theme: Theme) => theme.palette.mode === 'dark' ? '#1e293b' : '#ffffff';
const getSurfaceBg = (theme: Theme) => theme.palette.mode === 'dark' ? '#1e293b' : '#f8fafc';
const accentBlue = '#1d4ed8';
const accentCyan = '#0ea5e9';

// Type for sx prop that accepts theme
export type SxProp = (theme: Theme) => Record<string, any> | Record<string, any>;

export const adminPageShellSx = (theme: Theme) => ({
  p: { xs: 1.25, md: 2 },
  borderRadius: 4,
  background: theme.palette.mode === 'dark'
    ? `radial-gradient(circle at top right, ${alpha('#0ea5e9', 0.08)} 0%, transparent 52%), linear-gradient(180deg, ${alpha('#1e293b', 0.96)} 0%, ${alpha('#0f172a', 0.98)} 100%)`
    : `radial-gradient(circle at top right, ${alpha(accentCyan, 0.12)} 0%, transparent 52%), linear-gradient(180deg, ${alpha('#f8fafc', 0.96)} 0%, ${alpha('#ffffff', 0.98)} 100%)`,
});

export const adminHeroPaperSx = (theme: Theme) => ({
  mb: 2,
  px: { xs: 2, md: 3 },
  py: { xs: 2, md: 2.5 },
  borderRadius: 3,
  border: '1px solid',
  borderColor: alpha(getBaseBorder(theme), 0.1),
  background: `linear-gradient(135deg, ${alpha('#0f172a', 0.96)} 0%, ${alpha(accentBlue, 0.9)} 52%, ${alpha(accentCyan, 0.86)} 100%)`,
  boxShadow: `0 12px 32px ${alpha(getBaseInk(theme), 0.22)}`,
});

export const adminHeroEyebrowSx = (theme: Theme) => ({
  color: alpha('#ffffff', 0.8),
  letterSpacing: 1.5,
  fontWeight: 700,
});

export const adminHeroTitleSx = (theme: Theme) => ({
  color: '#ffffff',
  fontWeight: 700,
  lineHeight: 1.2,
});

export const adminHeroSubtitleSx = (theme: Theme) => ({
  color: alpha('#ffffff', 0.86),
  mt: 0.5,
});

export const adminHeroBadgeSx = (theme: Theme) => ({
  color: '#ffffff',
  borderColor: alpha('#ffffff', 0.45),
  backgroundColor: alpha('#ffffff', 0.12),
  fontWeight: 600,
});

export const adminPanelPaperSx = (theme: Theme) => ({
  p: 2,
  mb: 2,
  borderRadius: 3,
  border: '1px solid',
  borderColor: alpha(getBaseBorder(theme), 0.1),
  backgroundColor: alpha(getCardBg(theme), 0.96),
});

export const adminTableSurfaceSx = (theme: Theme) => ({
  borderRadius: 3,
  border: '1px solid',
  borderColor: alpha(getBaseBorder(theme), 0.1),
  backgroundColor: alpha(getCardBg(theme), 0.98),
  boxShadow: `0 10px 24px ${alpha(getBaseInk(theme), 0.06)}`,
});

export const adminTableHeaderRowSx = (theme: Theme) => ({
  backgroundColor: theme.palette.mode === 'dark' ? alpha('#334155', 0.5) : alpha('#f1f5f9', 0.72),
});

export const adminSelectSx = (theme: Theme) => ({
  borderRadius: 2,
  backgroundColor: alpha(getSurfaceBg(theme), 0.8),
});

export const adminLoadingPaperSx = (theme: Theme) => ({
  p: 4,
  borderRadius: 3,
  border: '1px solid',
  borderColor: alpha(getBaseBorder(theme), 0.1),
  display: 'flex',
  justifyContent: 'center',
});

export const adminScorecardSurfaceSx = (theme: Theme) => ({
  p: { xs: 1.5, md: 2 },
  borderRadius: 3,
  border: '1px solid',
  borderColor: alpha(getBaseBorder(theme), 0.12),
  backgroundColor: alpha(getCardBg(theme), 0.98),
  boxShadow: `0 10px 24px ${alpha(getBaseInk(theme), 0.06)}`,
});

export const adminInnerTableSx = (theme: Theme) => ({
  borderRadius: 2,
  border: '1px solid',
  borderColor: alpha(getBaseBorder(theme), 0.08),
  overflowX: 'auto',
});

export const adminInnerTableHeadSx = (theme: Theme) => ({
  backgroundColor: theme.palette.mode === 'dark' ? alpha('#334155', 0.7) : alpha('#f8fafc', 0.9),
});
