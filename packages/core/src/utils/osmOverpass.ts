import {
  CourseMapping,
  OsmGreenElement,
  OsmHoleElement,
  pairHolesToGreens,
  parseOsmGreens,
  parseOsmHoles,
} from './osmCourseMapping';

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

export interface OsmFetchResult {
  holes: OsmHoleElement[];
  greens: OsmGreenElement[];
}

export async function fetchOsmGolfElements(
  lat: number,
  lng: number,
  radiusMeters = 2500
): Promise<OsmFetchResult> {
  const query = `[out:json][timeout:60];
(way["golf"="hole"](around:${radiusMeters},${lat},${lng});
 way["golf"="green"](around:${radiusMeters},${lat},${lng}););
out geom;`;

  const response = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ data: query }).toString(),
  });
  if (!response.ok) {
    throw new Error(`OpenStreetMap request failed (${response.status}). The server may be busy; try again.`);
  }
  const data = await response.json();
  const elements: Array<OsmHoleElement & OsmGreenElement> = data.elements ?? [];
  return {
    holes: elements.filter((e) => e.tags?.golf === 'hole'),
    greens: elements.filter((e) => e.tags?.golf === 'green'),
  };
}

export async function buildCourseMapping(
  lat: number,
  lng: number,
  radiusMeters?: number
): Promise<CourseMapping[]> {
  const { holes, greens } = await fetchOsmGolfElements(lat, lng, radiusMeters);
  return pairHolesToGreens(parseOsmHoles(holes), parseOsmGreens(greens));
}
