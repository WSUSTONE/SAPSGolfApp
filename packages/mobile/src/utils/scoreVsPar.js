// Mirror of packages/core/src/utils/scoreVsPar.ts.
// Mobile package doesn't link to @saps-golf/core, so we keep a local copy.

export const SCORE_VS_PAR_COLORS = {
  'eagle-or-better': '#d32f2f',
  birdie: '#d32f2f',
  par: '#1976d2',
  bogey: '#000000',
  'double-or-worse': '#000000',
};

export function getScoreVsPar(score, par) {
  if (
    score == null ||
    par == null ||
    !Number.isFinite(score) ||
    !Number.isFinite(par) ||
    score <= 0 ||
    par <= 0
  ) {
    return null;
  }
  const diff = score - par;
  if (diff <= -2) return 'eagle-or-better';
  if (diff === -1) return 'birdie';
  if (diff === 0) return 'par';
  if (diff === 1) return 'bogey';
  return 'double-or-worse';
}

export function getScoreColor(score, par) {
  const vsPar = getScoreVsPar(score, par);
  return vsPar ? SCORE_VS_PAR_COLORS[vsPar] : null;
}
