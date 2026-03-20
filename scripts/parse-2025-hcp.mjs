import ExcelJS from 'exceljs';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const filePath = path.resolve(__dirname, '..', 'docs', '2025 SAPS HCP Worksheet.xlsx');

const SKIP_SHEETS = ['2025 SAPS Teams', 'Main Sheet'];

function cellNum(ws, row, col) {
  const v = ws.getCell(row, col).value;
  if (v == null || v === '') return NaN;
  if (typeof v === 'number') return v;
  if (typeof v === 'object' && 'result' in v) return Number(v.result);
  return Number(v);
}
function cellStr(ws, row, col) {
  const v = ws.getCell(row, col).value;
  if (v == null) return '';
  if (typeof v === 'object' && 'result' in v) return String(v.result ?? '');
  return String(v);
}

async function main() {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);

  const allPlayers = [];
  let totalRounds = 0;

  workbook.eachSheet((ws) => {
    const sheetName = ws.name;
    if (SKIP_SHEETS.includes(sheetName)) return;

    // Extract tournament rounds (right side, cols J-O = 10-15, 1-indexed)
    const rounds = [];

    for (let r = 4; r <= 23; r++) {
      const roundNum = cellNum(ws, r, 10);  // col J
      const course = cellStr(ws, r, 11).trim(); // col K
      const score = cellNum(ws, r, 12);     // col L
      const rating = cellNum(ws, r, 13);    // col M
      const slope = cellNum(ws, r, 14);     // col N
      const diff = cellNum(ws, r, 15);      // col O
      const top8Val = cellNum(ws, r, 16);   // col P
      const top8 = !isNaN(top8Val) ? top8Val : null;

      if (roundNum && score && rating && slope) {
        rounds.push({ round: roundNum, course, score, rating, slope, diff: isNaN(diff) ? 0 : diff, top8 });
      }
    }

    // Full player name is in row 1, col C (col 3); fall back to tab name
    const fullName = cellStr(ws, 1, 3).trim() || sheetName;

    if (rounds.length === 0) return;

    // Detect consecutive triples (3x new member rule)
    let possibleTriples = 0;
    for (let i = 0; i < rounds.length - 2; i++) {
      const a = rounds[i], b = rounds[i + 1], c = rounds[i + 2];
      if (a.course === b.course && b.course === c.course &&
          a.score === b.score && b.score === c.score &&
          a.rating === b.rating && b.rating === c.rating) {
        possibleTriples++;
      }
    }

    totalRounds += rounds.length;

    allPlayers.push({
      playerName: fullName,
      rounds,
      possibleTriples,
    });
  });

  // Print summary
  console.log(`Players with tournament rounds: ${allPlayers.length}`);
  console.log(`Total tournament rounds: ${totalRounds}`);

  const triplePs = allPlayers.filter(p => p.possibleTriples > 0);
  console.log(`\nPlayers with possible 3x triples: ${triplePs.length}`);
  for (const p of triplePs.slice(0, 5)) {
    console.log(`  ${p.playerName}: ${p.possibleTriples} triples, ${p.rounds.length} rounds`);
  }

  const allCourses = [...new Set(allPlayers.flatMap(p => p.rounds.map(r => r.course.toLowerCase())))];
  console.log(`\nUnique tournament course names: ${allCourses.join(', ')}`);

  // Write output JSON
  const outputPath = path.resolve(__dirname, '..', 'docs', '2025-tournament-rounds.json');
  fs.writeFileSync(outputPath, JSON.stringify(allPlayers, null, 2));
  console.log(`\nWrote ${outputPath}`);
}

main().catch(console.error);
