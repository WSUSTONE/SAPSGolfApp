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

export interface OsmPinElement {
  type: string;
  id: number;
  tags?: Record<string, string>;
  lat?: number;
  lon?: number;
}

export interface OsmPin {
  id: number;
  lat: number;
  lng: number;
}

export interface OsmCourseElement {
  type: string;
  id: number;
  tags?: Record<string, string>;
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

export interface OsmCourseArea {
  name: string;
  outline: LatLng[];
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
  /** 'pin' when OpenStreetMap has only the flag for this hole (no green outline). */
  greenSource?: 'green' | 'pin';
}

export interface CourseMapping {
  course: string;
  holes: MappedHole[];
  warnings: string[];
}

const MAX_GAP_METERS = 50;
// A flag this close to the end of a hole line is that hole's pin.
const PIN_MAX_METERS = 15;
const EARTH_RADIUS_METERS = 6371000;
export const UNNAMED_COURSE = 'Unnamed course';

function haversineMeters(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h));
}

// Ray casting on lat/lng; fine at golf-course scale.
export function pointInPolygon(point: LatLng, polygon: LatLng[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.lat > point.lat !== b.lat > point.lat) {
      const crossLng = ((b.lng - a.lng) * (point.lat - a.lat)) / (b.lat - a.lat) + a.lng;
      if (point.lng < crossLng) inside = !inside;
    }
  }
  return inside;
}

// Distance from a point to a polygon's edge (0 when inside), using a local flat projection.
export function distanceToPolygonMeters(point: LatLng, polygon: LatLng[]): number {
  if (pointInPolygon(point, polygon)) return 0;
  const metersPerDegLat = (Math.PI / 180) * EARTH_RADIUS_METERS;
  const metersPerDegLng = metersPerDegLat * Math.cos((point.lat * Math.PI) / 180);
  const project = (p: LatLng) => ({
    x: (p.lng - point.lng) * metersPerDegLng,
    y: (p.lat - point.lat) * metersPerDegLat,
  });
  let best = Infinity;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = project(polygon[j]);
    const b = project(polygon[i]);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / lengthSq));
    best = Math.min(best, Math.hypot(a.x + t * dx, a.y + t * dy));
  }
  return best;
}

function polygonArea(polygon: LatLng[]): number {
  let sum = 0;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    sum += polygon[j].lng * polygon[i].lat - polygon[i].lng * polygon[j].lat;
  }
  return Math.abs(sum) / 2;
}

// Course name from a hole's name: "Pacific Dunes  Hole 7" -> "Pacific Dunes", "Great Blue 7" -> "Great Blue"
export function normalizeCourseName(name: string): string {
  return name
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s*\d+$/, '')
    .replace(/\s+hole$/i, '')
    .trim();
}

export function parseOsmCourses(elements: OsmCourseElement[]): OsmCourseArea[] {
  const courses: OsmCourseArea[] = [];
  for (const el of elements) {
    const name = el.tags?.name;
    if (el.tags?.leisure !== 'golf_course' || !name || !el.geometry || el.geometry.length < 4) continue;
    courses.push({
      name: name.replace(/\s+/g, ' ').trim(),
      outline: el.geometry.map((p) => ({ lat: p.lat, lng: p.lon })),
    });
  }
  return courses;
}

// A hole belongs to the course named on the hole itself (golf:course:name, the OpenStreetMap
// tag multi-course resorts use, or name); unnamed holes (most OpenStreetMap courses) belong
// to the smallest named golf course area that contains the hole's midpoint.
export function parseOsmHoles(elements: OsmHoleElement[], courses: OsmCourseArea[] = []): OsmHole[] {
  const holes: OsmHole[] = [];
  const byArea = [...courses].sort((a, b) => polygonArea(a.outline) - polygonArea(b.outline));
  for (const el of elements) {
    const tags = el.tags ?? {};
    const geometry = el.geometry;
    const first = geometry?.[0];
    const last = geometry?.[geometry.length - 1];
    if (tags.golf !== 'hole' || !geometry || !first || !last || !tags.ref || !tags.par) continue;
    const holeNumber = Number(tags.ref);
    const par = Number(tags.par);
    if (!Number.isInteger(holeNumber) || !Number.isInteger(par)) continue;

    const taggedName = tags['golf:course:name'] || tags.name;
    let course = taggedName ? normalizeCourseName(taggedName) : '';
    if (!course) {
      const mid = geometry[Math.floor(geometry.length / 2)];
      const midPoint = { lat: mid.lat, lng: mid.lon };
      course = byArea.find((c) => pointInPolygon(midPoint, c.outline))?.name ?? UNNAMED_COURSE;
    }

    holes.push({
      course,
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

export function parseOsmPins(elements: OsmPinElement[]): OsmPin[] {
  return elements
    .filter((el) => el.tags?.golf === 'pin' && el.lat != null && el.lon != null)
    .map((el) => ({ id: el.id, lat: el.lat as number, lng: el.lon as number }));
}

// Each hole's green is the green its hole line ends in, or else the green whose edge is
// closest to the end of the line. Greens are shared across courses, so a green claimed
// twice is reported rather than silently reused. When no usable green is mapped (none
// near, or the nearest belongs to another hole) but a flag (golf=pin) sits at the end of
// the hole line, the flag is used as the green's center, without an outline.
export function pairHolesToGreens(holes: OsmHole[], greens: OsmGreen[], pins: OsmPin[] = []): CourseMapping[] {
  const byCourse = new Map<string, CourseMapping>();
  const claimedBy = new Map<number, string>();

  for (const hole of holes) {
    const end = { lat: hole.endLat, lng: hole.endLng };
    let best: OsmGreen | null = null;
    let bestGap = Infinity;
    for (const green of greens) {
      const gap =
        green.outline && green.outline.length >= 3
          ? distanceToPolygonMeters(end, green.outline)
          : haversineMeters(hole.endLat, hole.endLng, green.lat, green.lng);
      if (gap < bestGap) {
        best = green;
        bestGap = gap;
      }
    }

    const mapping = byCourse.get(hole.course) ?? { course: hole.course, holes: [], warnings: [] };
    byCourse.set(hole.course, mapping);

    const holeKey = `${hole.course} ${hole.holeNumber}`;
    const prior = best ? claimedBy.get(best.id) : undefined;

    if (!best || prior || bestGap > MAX_GAP_METERS) {
      let pin: OsmPin | null = null;
      let pinGap = Infinity;
      for (const p of pins) {
        const gap = haversineMeters(hole.endLat, hole.endLng, p.lat, p.lng);
        if (gap < pinGap) {
          pin = p;
          pinGap = gap;
        }
      }
      if (pin && pinGap <= PIN_MAX_METERS) {
        mapping.warnings.push(
          `Hole ${hole.holeNumber}: no green outline in OpenStreetMap, using the flag (no front/back distances)`
        );
        mapping.holes.push({
          holeNumber: hole.holeNumber,
          par: hole.par,
          greenId: pin.id,
          greenLat: pin.lat,
          greenLng: pin.lng,
          gapMeters: Math.round(pinGap),
          outline: null,
          teeLat: hole.teeLat,
          teeLng: hole.teeLng,
          greenSource: 'pin',
        });
        continue;
      }
    }

    if (!best) {
      mapping.warnings.push(`Hole ${hole.holeNumber}: no green found`);
      continue;
    }

    if (prior) {
      mapping.warnings.push(`Hole ${hole.holeNumber}: green already claimed by ${prior}`);
      continue;
    }
    claimedBy.set(best.id, holeKey);

    if (bestGap > MAX_GAP_METERS) {
      mapping.warnings.push(`Hole ${hole.holeNumber}: nearest green is ${Math.round(bestGap)} m away`);
    }
    if (hole.par < 3 || hole.par > 6) {
      mapping.warnings.push(`Hole ${hole.holeNumber}: par ${hole.par} looks wrong in OpenStreetMap`);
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
      greenSource: 'green',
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

// The green an admin clicked: the one containing the point, else the nearest green edge
// (or center, for greens without an outline) within maxMeters.
export function findGreenAt(point: LatLng, greens: OsmGreen[], maxMeters = 10): OsmGreen | null {
  let best: OsmGreen | null = null;
  let bestGap = Infinity;
  for (const g of greens) {
    const gap = g.outline && g.outline.length >= 3
      ? (pointInPolygon(point, g.outline) ? 0 : distanceToPolygonMeters(point, g.outline))
      : haversineMeters(point.lat, point.lng, g.lat, g.lng);
    if (gap < bestGap) {
      best = g;
      bestGap = gap;
    }
  }
  return best && bestGap <= maxMeters ? best : null;
}
