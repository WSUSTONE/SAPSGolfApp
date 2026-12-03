import {
  CourseMapping,
  OsmGreen,
  OsmCourseElement,
  OsmGreenElement,
  OsmHoleElement,
  OsmPinElement,
  pairHolesToGreens,
  parseOsmCourses,
  parseOsmGreens,
  parseOsmHoles,
  parseOsmPins,
} from './osmCourseMapping';

// Both allow browser (CORS) requests; the main server is often busy, so fall back to the mirror.
const OVERPASS_URLS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

export interface OsmFetchResult {
  holes: OsmHoleElement[];
  greens: OsmGreenElement[];
  courses: OsmCourseElement[];
  pins: OsmPinElement[];
}

export async function fetchOsmGolfElements(
  lat: number,
  lng: number,
  radiusMeters = 2500
): Promise<OsmFetchResult> {
  const query = `[out:json][timeout:60];
(way["golf"="hole"](around:${radiusMeters},${lat},${lng});
 way["golf"="green"](around:${radiusMeters},${lat},${lng});
 way["leisure"="golf_course"](around:${radiusMeters},${lat},${lng});
 node["golf"="pin"](around:${radiusMeters},${lat},${lng}););
out geom;`;

  let lastStatus: number | string = 'no response';
  for (const url of OVERPASS_URLS) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ data: query }).toString(),
      });
      if (!response.ok) {
        lastStatus = response.status;
        continue;
      }
      const data = await response.json();
      const elements: Array<OsmHoleElement & OsmGreenElement & OsmCourseElement & OsmPinElement> = data.elements ?? [];
      return {
        holes: elements.filter((e) => e.tags?.golf === 'hole'),
        greens: elements.filter((e) => e.tags?.golf === 'green'),
        courses: elements.filter((e) => e.tags?.leisure === 'golf_course'),
        pins: elements.filter((e) => e.tags?.golf === 'pin'),
      };
    } catch (e) {
      lastStatus = e instanceof Error ? e.message : String(e);
    }
  }
  throw new Error(`OpenStreetMap request failed (${lastStatus}). The servers may be busy; try again.`);
}

export interface CourseMappingData {
  mappings: CourseMapping[];
  /** Every green near the course, paired or not, so admins can assign them by hand. */
  greens: OsmGreen[];
}

export async function fetchCourseMappingData(
  lat: number,
  lng: number,
  radiusMeters?: number
): Promise<CourseMappingData> {
  const { holes, greens, courses, pins } = await fetchOsmGolfElements(lat, lng, radiusMeters);
  const parsedGreens = parseOsmGreens(greens);
  return {
    mappings: pairHolesToGreens(parseOsmHoles(holes, parseOsmCourses(courses)), parsedGreens, parseOsmPins(pins)),
    greens: parsedGreens,
  };
}

export async function buildCourseMapping(
  lat: number,
  lng: number,
  radiusMeters?: number
): Promise<CourseMapping[]> {
  const { holes, greens, courses, pins } = await fetchOsmGolfElements(lat, lng, radiusMeters);
  return pairHolesToGreens(
    parseOsmHoles(holes, parseOsmCourses(courses)),
    parseOsmGreens(greens),
    parseOsmPins(pins)
  );
}
