/**
 * Pure scoring utilities for SAPS Golf mobile.
 * These functions are framework-free so they can be unit-tested with plain Jest.
 */

/**
 * Calculate stroke counts per positional hole (1–9) for a single player.
 *
 * Stroke allocation order:
 *   Front nine: odd SIs first (ascending), then even SIs (ascending)
 *   Back  nine: even SIs first (ascending), then odd SIs (ascending)
 *
 * @param {number}   playerHcp          - player course handicap
 * @param {number}   opponentHcp        - opponent course handicap
 * @param {number[]} holeStrokeIndexes  - SI for each hole in positional order (length = 9)
 * @param {'front'|'back'} ninePlayed
 * @returns {Map<number,number>}  positional hole (1–9) → stroke count (0, 1, or 2)
 */
function calcStrokeCounts(playerHcp, opponentHcp, holeStrokeIndexes, ninePlayed) {
  const diff = playerHcp - opponentHcp;
  const effectiveStrokes = diff > 0 ? Math.round(diff) : 0;
  const counts = new Map();
  for (let i = 1; i <= holeStrokeIndexes.length; i++) counts.set(i, 0);
  if (effectiveStrokes === 0) return counts;

  const isFront = ninePlayed !== 'back';
  const siToHole = new Map();
  holeStrokeIndexes.forEach((si, idx) => siToHole.set(si, idx + 1));

  const oddSIs  = holeStrokeIndexes.filter(si => si % 2 === 1).sort((a, b) => a - b);
  const evenSIs = holeStrokeIndexes.filter(si => si % 2 === 0).sort((a, b) => a - b);
  const order   = isFront ? [...oddSIs, ...evenSIs] : [...evenSIs, ...oddSIs];

  if (effectiveStrokes <= 9) {
    order.slice(0, effectiveStrokes).forEach(si => {
      const h = siToHole.get(si);
      if (h) counts.set(h, 1);
    });
  } else {
    for (let h = 1; h <= holeStrokeIndexes.length; h++) counts.set(h, 1);
    const sorted = [...holeStrokeIndexes].sort((a, b) => a - b);
    for (let i = 0; i < effectiveStrokes - 9 && i < sorted.length; i++) {
      const h = siToHole.get(sorted[i]);
      if (h) counts.set(h, (counts.get(h) || 0) + 1);
    }
  }
  return counts;
}

/**
 * Compute hole-by-hole and total match points for a completed round.
 *
 * Throws if either player has no gross total (incomplete scores) or if
 * player IDs are missing.
 *
 * @param {object} opts
 * @param {Array<{number:number, strokeIndex:number}>} opts.holes
 * @param {Array<{holeNumber:number, playerId:string, strokes:number}>} opts.scores
 * @param {string} opts.playerId
 * @param {string} opts.opponentId
 * @param {number} opts.playerHcp
 * @param {number} opts.opponentHcp
 * @param {'front'|'back'} opts.ninePlayed
 * @returns {{
 *   playerPoints: number,
 *   opponentPoints: number,
 *   playerGross: number,
 *   opponentGross: number,
 *   playerMatchNet: number,
 *   opponentMatchNet: number,
 * }}
 */
function computeMatchResult({ holes, scores, playerId, opponentId, playerHcp, opponentHcp, ninePlayed }) {
  if (!playerId || !opponentId) {
    throw new Error('Player IDs are required to compute match result.');
  }

  const strokeIndexes = holes.filter(h => h).map(h => h.strokeIndex);
  const pStrokeCounts = calcStrokeCounts(playerHcp, opponentHcp, strokeIndexes, ninePlayed);
  const oStrokeCounts = calcStrokeCounts(opponentHcp, playerHcp, strokeIndexes, ninePlayed);

  let playerPoints = 0;
  let opponentPoints = 0;
  let playerGross = 0;
  let opponentGross = 0;
  let playerMatchNet = 0;
  let opponentMatchNet = 0;

  holes.forEach((hole, idx) => {
    if (!hole) return;
    const positional = idx + 1;
    const pScore = scores.find(s => s.holeNumber === hole.number && s.playerId === playerId);
    const oScore = scores.find(s => s.holeNumber === hole.number && s.playerId === opponentId);
    const ps = pScore?.strokes || 0;
    const os = oScore?.strokes || 0;
    if (ps > 0) playerGross += ps;
    if (os > 0) opponentGross += os;

    if (ps > 0 && os > 0) {
      const pStrokes = pStrokeCounts.get(positional) || 0;
      const oStrokes = oStrokeCounts.get(positional) || 0;
      const pNet = ps - pStrokes;
      const oNet = os - oStrokes;
      playerMatchNet += pNet;
      opponentMatchNet += oNet;
      if (pNet < oNet) playerPoints += 1;
      else if (oNet < pNet) opponentPoints += 1;
      else { playerPoints += 0.5; opponentPoints += 0.5; }
    }
  });

  // Guard: abort before applying bonus if scores are missing
  if (playerGross === 0 || opponentGross === 0) {
    throw new Error(
      'Scores appear incomplete — one or both players have no total. ' +
      'Please re-enter any missing holes and try again.'
    );
  }

  // Bonus 3 pts for lowest differential net total
  if (playerMatchNet > 0 && opponentMatchNet > 0) {
    if (playerMatchNet < opponentMatchNet) playerPoints += 3;
    else if (opponentMatchNet < playerMatchNet) opponentPoints += 3;
    else { playerPoints += 1.5; opponentPoints += 1.5; }
  }

  return { playerPoints, opponentPoints, playerGross, opponentGross, playerMatchNet, opponentMatchNet };
}

/**
 * Build the totals + points used to finalize a player_match row, accounting
 * for absent flags. Routes through computeMatchResult when both players are
 * present (throws on incomplete scores per that contract); otherwise applies
 * the SAPS absent rules:
 *   • both absent  → 0 / 0
 *   • player absent only   → 0 / 8, opponent gross summed from scores
 *   • opponent absent only → 8 / 0, player gross summed from scores
 *
 * @param {object} opts
 * @param {Array<{number:number, strokeIndex:number}>} opts.holes
 * @param {Array<{holeNumber:number, playerId:string, strokes:number}>} opts.scores
 * @param {string}  opts.playerId
 * @param {string}  opts.opponentId
 * @param {number}  opts.playerHcp
 * @param {number}  opts.opponentHcp
 * @param {'front'|'back'} opts.ninePlayed
 * @param {boolean} [opts.playerAbsent=false]
 * @param {boolean} [opts.opponentAbsent=false]
 * @returns {{
 *   playerGross: number,
 *   opponentGross: number,
 *   playerPoints: number,
 *   opponentPoints: number,
 * }}
 */
function buildFinishTotals({
  holes,
  scores,
  playerId,
  opponentId,
  playerHcp,
  opponentHcp,
  ninePlayed,
  playerAbsent = false,
  opponentAbsent = false,
}) {
  if (playerAbsent && opponentAbsent) {
    return { playerGross: 0, opponentGross: 0, playerPoints: 0, opponentPoints: 0 };
  }

  const sumGross = (pid) => (scores || [])
    .filter(s => s.playerId === pid && (s.strokes || 0) > 0)
    .reduce((sum, s) => sum + (s.strokes || 0), 0);

  if (playerAbsent) {
    return {
      playerGross: 0,
      opponentGross: sumGross(opponentId),
      playerPoints: 0,
      opponentPoints: 8,
    };
  }

  if (opponentAbsent) {
    return {
      playerGross: sumGross(playerId),
      opponentGross: 0,
      playerPoints: 8,
      opponentPoints: 0,
    };
  }

  // Both present — delegate to the full stroke-allocated calc.
  // computeMatchResult throws if either gross is 0 (incomplete scores).
  const r = computeMatchResult({
    holes,
    scores,
    playerId,
    opponentId,
    playerHcp,
    opponentHcp,
    ninePlayed,
  });
  return {
    playerGross: r.playerGross,
    opponentGross: r.opponentGross,
    playerPoints: r.playerPoints,
    opponentPoints: r.opponentPoints,
  };
}

// Auto-advance to the next hole only once scoring on the hole settles, so
// +/- taps on the last player's score don't land on the next hole.
// Returns 'schedule' (start or restart the advance timer), 'cancel', or 'none'.
function holeAdvanceAction({ wasComplete, isComplete, pending }) {
  if (!isComplete) return pending ? 'cancel' : 'none';
  if (!wasComplete || pending) return 'schedule';
  return 'none';
}

const HOLE_ADVANCE_DELAY_MS = 2000;

module.exports = { calcStrokeCounts, computeMatchResult, buildFinishTotals, holeAdvanceAction, HOLE_ADVANCE_DELAY_MS };
