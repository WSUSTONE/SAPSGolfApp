// Shared color logic for combo-tee per-hole markers, used by both the on-screen
// dot (useComboTeeSources) and the PDF tee sheet.

// Fallback palette for tees whose name is NOT a color (e.g. "12", "11", "10").
export const COMBO_PALETTE = [
  '#2563eb', '#16a34a', '#f59e0b', '#dc2626',
  '#7c3aed', '#0891b2', '#db2777', '#65a30d',
];

// A tee literally named after a color gets that color (matches the color word
// anywhere in the name, e.g. "Championship Blue"). White uses a near-white fill.
const COLOR_NAMES: Array<[string, string]> = [
  ['black', '#111827'],
  ['blue', '#2563eb'],
  ['green', '#16a34a'],
  ['white', '#f3f4f6'],
  ['red', '#dc2626'],
  ['gold', '#d4af37'],
  ['yellow', '#eab308'],
  ['orange', '#ea580c'],
  ['purple', '#7c3aed'],
  ['pink', '#db2777'],
  ['teal', '#0d9488'],
  ['silver', '#9ca3af'],
  ['grey', '#6b7280'],
  ['gray', '#6b7280'],
  ['copper', '#b45309'],
  ['bronze', '#b45309'],
];

export function namedTeeColor(name: string): string | null {
  const n = name.trim().toLowerCase();
  const exact = COLOR_NAMES.find(([w]) => w === n);
  if (exact) return exact[1];
  const contains = COLOR_NAMES.find(([w]) => n.includes(w));
  return contains ? contains[1] : null;
}

// Assign a color per distinct source-tee name in first-appearance order: the
// tee's own color when named after one, else the next palette slot.
export function buildTeeColorMap(names: (string | null | undefined)[]): Map<string, string> {
  const map = new Map<string, string>();
  let paletteIdx = 0;
  for (const raw of names) {
    const nm = raw?.trim();
    if (nm && !map.has(nm)) {
      map.set(nm, namedTeeColor(nm) ?? COMBO_PALETTE[paletteIdx++ % COMBO_PALETTE.length]);
    }
  }
  return map;
}

// '#rrggbb' or '#rgb' -> [r,g,b] for jsPDF setFillColor.
export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
