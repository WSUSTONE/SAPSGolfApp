export interface OsmHoleElement {
  type: string;
  id: number;
  tags?: Record<string, string>;
  geometry?: Array<{ lat: number; lon: number }>;
}

export interface OsmGreenElement {
  type: string;
  id: number;
  tags?: Record<string, string>;
  center?: { lat: number; lon: number };
  geometry?: Array<{ lat: number; lon: number }>;
}

export interface OsmHole {
  course: string;
  holeNumber: number;
  par: number;
  endLat: number;
  endLng: number;
  teeLat: number;
  teeLng: number;
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface OsmGreen {
  id: number;
  lat: number;
  lng: number;
  outline: LatLng[] | null;
}

export interface MappedHole {
  holeNumber: number;
  par: number;
  greenId: number;
  greenLat: number;
  greenLng: number;
  gapMeters: number;
  outline: LatLng[] | null;
  teeLat: number;
  teeLng: number;
}

export interface CourseMapping {
  course: string;
  holes: MappedHole[];
  warnings: string[];
}

const MAX_GAP_METERS = 50;

function haversineMeters(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

export function parseOsmHoles(elements: OsmHoleElement[]): OsmHole[] {
  const holes: OsmHole[] = [];
  for (const el of elements) {
    const tags = el.tags ?? {};
    const first = el.geometry?.[0];
    const last = el.geometry?.[el.geometry.length - 1];
    if (tags.golf !== 'hole' || !first || !last || !tags.name || !tags.ref || !tags.par) continue;
    const holeNumber = Number(tags.ref);
    const par = Number(tags.par);
    if (!Number.isInteger(holeNumber) || !Number.isInteger(par)) continue;
    holes.push({
      course: tags.name.replace(/\s+\d+$/, ''),
      holeNumber,
      par,
      endLat: last.lat,
      endLng: last.lon,
      teeLat: first.lat,
      teeLng: first.lon,
    });
  }
  return holes;
}

export function parseOsmGreens(elements: OsmGreenElement[]): OsmGreen[] {
  const greens: OsmGreen[] = [];
  for (const el of elements) {
    if (el.tags?.golf !== 'green') continue;
    const outline = el.geometry?.length ? el.geometry.map((p) => ({ lat: p.lat, lng: p.lon })) : null;
    if (el.center) {
      greens.push({ id: el.id, lat: el.center.lat, lng: el.center.lon, outline });
    } else if (outline) {
      const n = outline.length;
      greens.push({
        id: el.id,
        lat: outline.reduce((sum, p) => sum + p.lat, 0) / n,
        lng: outline.reduce((sum, p) => sum + p.lng, 0) / n,
        outline,
      });
    }
  }
  return greens;
}

// Each hole's green is the closest green to the end of its hole line.
// Greens are shared across courses, so a green claimed twice is reported rather than silently reused.
export function pairHolesToGreens(holes: OsmHole[], greens: OsmGreen[]): CourseMapping[] {
  const byCourse = new Map<string, CourseMapping>();
  const claimedBy = new Map<number, string>();

  for (const hole of holes) {
    let best: OsmGreen | null = null;
    let bestGap = Infinity;
    for (const green of greens) {
      const gap = haversineMeters(hole.endLat, hole.endLng, green.lat, green.lng);
      if (gap < bestGap) {
        best = green;
        bestGap = gap;
      }
    }

    const mapping = byCourse.get(hole.course) ?? { course: hole.course, holes: [], warnings: [] };
    byCourse.set(hole.course, mapping);

    if (!best) {
      mapping.warnings.push(`Hole ${hole.holeNumber}: no green found`);
      continue;
    }

    const holeKey = `${hole.course} ${hole.holeNumber}`;
    const prior = claimedBy.get(best.id);
    if (prior) {
      mapping.warnings.push(`Hole ${hole.holeNumber}: green already claimed by ${prior}`);
      continue;
    }
    claimedBy.set(best.id, holeKey);

    if (bestGap > MAX_GAP_METERS) {
      mapping.warnings.push(`Hole ${hole.holeNumber}: nearest green is ${Math.round(bestGap)} m away`);
    }

    mapping.holes.push({
      holeNumber: hole.holeNumber,
      par: hole.par,
      greenId: best.id,
      greenLat: best.lat,
      greenLng: best.lng,
      gapMeters: Math.round(bestGap),
      outline: best.outline,
      teeLat: hole.teeLat,
      teeLng: hole.teeLng,
    });
  }

  for (const mapping of byCourse.values()) {
    mapping.holes.sort((a, b) => a.holeNumber - b.holeNumber);
    const numbers = mapping.holes.map((h) => h.holeNumber);
    if (new Set(numbers).size !== numbers.length) {
      mapping.warnings.push('Duplicate hole numbers');
    }
  }

  return Array.from(byCourse.values());
}
