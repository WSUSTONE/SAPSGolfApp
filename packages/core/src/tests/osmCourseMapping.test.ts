import fixture from './fixtures/heronLakesOsm.json';
import meadow from './fixtures/meadowLakesOsm.json';
import orchard from './fixtures/orchardHillsOsm.json';
import {
  findGreenAt,
  normalizeCourseName,
  OsmCourseElement,
  OsmGreenElement,
  OsmHoleElement,
  OsmPinElement,
  pairHolesToGreens,
  parseOsmCourses,
  parseOsmGreens,
  parseOsmHoles,
  parseOsmPins,
  UNNAMED_COURSE,
} from '../utils/osmCourseMapping';

const holes = parseOsmHoles(fixture.holes as OsmHoleElement[]);
const greens = parseOsmGreens(fixture.greens as OsmGreenElement[]);
const mappings = pairHolesToGreens(holes, greens);

describe('OpenStreetMap course mapping: Heron Lakes fixture', () => {
  it('parses all hole and green elements', () => {
    expect(holes).toHaveLength(36);
    expect(greens).toHaveLength(41);
  });

  it('splits the two Heron Lakes courses by hole name', () => {
    expect(mappings.map((m) => m.course).sort()).toEqual(['Great Blue', 'Greenback']);
  });

  it.each(['Great Blue', 'Greenback'])('%s has 18 holes numbered 1-18 totaling par 72', (course) => {
    const mapping = mappings.find((m) => m.course === course)!;
    expect(mapping.holes.map((h) => h.holeNumber)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
    expect(mapping.holes.reduce((sum, h) => sum + h.par, 0)).toBe(72);
  });

  it('records a tee point for every hole', () => {
    for (const mapping of mappings) {
      for (const hole of mapping.holes) {
        expect(Math.abs(hole.teeLat - hole.greenLat)).toBeGreaterThan(0);
        expect(Number.isFinite(hole.teeLng)).toBe(true);
      }
    }
  });

  it('never assigns the same green to two holes', () => {
    const ids = mappings.flatMap((m) => m.holes.map((h) => h.greenId));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps a green outline with at least 3 points for every hole', () => {
    for (const mapping of mappings) {
      for (const hole of mapping.holes) {
        expect(hole.outline).not.toBeNull();
        expect(hole.outline!.length).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('keeps every hole end within 50 m of its green and reports no warnings', () => {
    for (const mapping of mappings) {
      expect(mapping.warnings).toEqual([]);
      for (const hole of mapping.holes) {
        expect(hole.gapMeters).toBeLessThanOrEqual(50);
      }
    }
  });
});

describe('OpenStreetMap course mapping: Meadow Lakes fixture (holes without names)', () => {
  const meadowHoles = parseOsmHoles(
    meadow.holes as OsmHoleElement[],
    parseOsmCourses(meadow.courses as OsmCourseElement[])
  );
  const meadowMappings = pairHolesToGreens(meadowHoles, parseOsmGreens(meadow.greens as OsmGreenElement[]));

  it('assigns unnamed holes to the golf course area that contains them', () => {
    expect(meadowMappings.map((m) => m.course)).toEqual(['Meadow Lakes Golf Course']);
    expect(meadowMappings[0].holes.map((h) => h.holeNumber)).toEqual(
      Array.from({ length: 18 }, (_, i) => i + 1)
    );
  });

  it('pairs every hole with its own green next to the end of the hole line', () => {
    const ids = meadowMappings[0].holes.map((h) => h.greenId);
    expect(new Set(ids).size).toBe(18);
    for (const hole of meadowMappings[0].holes) {
      expect(hole.gapMeters).toBeLessThanOrEqual(50);
    }
  });

  it('flags the par 2 that OpenStreetMap has on hole 8', () => {
    expect(meadowMappings[0].warnings).toEqual(['Hole 8: par 2 looks wrong in OpenStreetMap']);
  });

  it('labels holes outside any named course area as unnamed', () => {
    const [hole] = parseOsmHoles([
      { type: 'way', id: 1, tags: { golf: 'hole', ref: '1', par: '4' }, geometry: [{ lat: 1, lon: 1 }, { lat: 1.001, lon: 1 }] },
    ]);
    expect(hole.course).toBe(UNNAMED_COURSE);
  });
});

describe('normalizeCourseName', () => {
  it.each([
    ['Great Blue 7', 'Great Blue'],
    ['Pacific Dunes  Hole 12', 'Pacific Dunes'],
    ['Bandon Dunes Hole 1', 'Bandon Dunes'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeCourseName(input)).toBe(expected);
  });
});

describe('pairHolesToGreens edge cases', () => {
  it('prefers the green the hole line ends in over a closer green center', () => {
    const square = (lat: number, lng: number, half: number) => [
      { lat: lat - half, lng: lng - half },
      { lat: lat - half, lng: lng + half },
      { lat: lat + half, lng: lng + half },
      { lat: lat + half, lng: lng - half },
    ];
    // Hole ends at the edge of a big green (id 1), 30 m from its center;
    // a small green (id 2) has its center 20 m away but the line doesn't end in it.
    const result = pairHolesToGreens(
      [{ course: 'Test', holeNumber: 1, par: 4, endLat: 45.60025, endLng: -122.7, teeLat: 45.598, teeLng: -122.7 }],
      [
        { id: 1, lat: 45.6, lng: -122.7, outline: square(45.6, -122.7, 0.0003) },
        { id: 2, lat: 45.60043, lng: -122.7, outline: square(45.60043, -122.7, 0.00005) },
      ]
    );
    expect(result[0].holes[0].greenId).toBe(1);
    expect(result[0].holes[0].gapMeters).toBe(0);
  });

  it('reports a hole whose green is already claimed instead of reusing it', () => {
    const sharedGreen = { id: 1, lat: 45.6, lng: -122.7 };
    const result = pairHolesToGreens(
      [
        { course: 'Test', holeNumber: 1, par: 4, endLat: 45.6, endLng: -122.7 },
        { course: 'Test', holeNumber: 2, par: 4, endLat: 45.6, endLng: -122.7 },
      ],
      [sharedGreen]
    );
    expect(result[0].holes).toHaveLength(1);
    expect(result[0].warnings.some((w) => w.includes('already claimed'))).toBe(true);
  });

  it('flags a hole whose nearest green is far away', () => {
    const result = pairHolesToGreens(
      [{ course: 'Test', holeNumber: 1, par: 4, endLat: 45.6, endLng: -122.7 }],
      [{ id: 9, lat: 45.7, lng: -122.7 }]
    );
    expect(result[0].warnings.some((w) => w.includes('away'))).toBe(true);
  });
});

describe('parseOsmHoles: golf:course:name (multi-course resorts like Paiute)', () => {
  const line = (lat: number) => [{ lat, lon: -115.3 }, { lat: lat + 0.001, lon: -115.3 }];
  const hole = (id: number, course: string, ref: string) => ({
    type: 'way', id, tags: { golf: 'hole', 'golf:course:name': course, ref, par: '4' }, geometry: line(36.35 + id * 0.002),
  });
  // One unnamed area around the whole resort, as Paiute has in OpenStreetMap.
  const resort = [{
    type: 'way', id: 1,
    tags: { leisure: 'golf_course', name: 'Las Vegas Paiute Golf Resort' },
    geometry: [
      { lat: 36.3, lon: -115.4 }, { lat: 36.3, lon: -115.2 }, { lat: 36.5, lon: -115.2 }, { lat: 36.5, lon: -115.4 }, { lat: 36.3, lon: -115.4 },
    ],
  }] as OsmCourseElement[];

  it('splits holes by golf:course:name instead of lumping them into the resort area', () => {
    const parsed = parseOsmHoles(
      [hole(1, 'Wolf', '1'), hole(2, 'Sun Mountain', '1'), hole(3, 'Snow Mountain', '1')] as OsmHoleElement[],
      parseOsmCourses(resort)
    );
    expect(parsed.map((h) => [h.course, h.holeNumber])).toEqual([
      ['Wolf', 1], ['Sun Mountain', 1], ['Snow Mountain', 1],
    ]);
  });
});

describe('OpenStreetMap course mapping: Orchard Hills fixture (hole 12 has a flag but no green outline)', () => {
  const courses = parseOsmCourses(orchard.courses as OsmCourseElement[]);
  const holesParsed = parseOsmHoles(orchard.holes as OsmHoleElement[], courses);
  const greensParsed = parseOsmGreens(orchard.greens as OsmGreenElement[]);

  it('without flags, hole 12 is dropped because the nearest green is hole 11s', () => {
    const [m] = pairHolesToGreens(holesParsed, greensParsed);
    expect(m.holes).toHaveLength(17);
    expect(m.warnings.some((w) => w.startsWith('Hole 12: green already claimed'))).toBe(true);
  });

  it('with flags, hole 12 uses its flag and all 18 holes map', () => {
    const [m] = pairHolesToGreens(holesParsed, greensParsed, parseOsmPins(orchard.pins as OsmPinElement[]));
    expect(m.holes.map((h) => h.holeNumber)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
    const h12 = m.holes.find((h) => h.holeNumber === 12)!;
    expect(h12.greenSource).toBe('pin');
    expect(h12.outline).toBeNull();
    expect(h12.gapMeters).toBeLessThanOrEqual(15);
    expect(new Set(m.holes.map((h) => h.greenId)).size).toBe(18);
    expect(m.warnings.some((w) => w.startsWith('Hole 12: no green outline'))).toBe(true);
    expect(m.warnings.some((w) => w.includes('already claimed'))).toBe(false);
  });
});

describe('findGreenAt', () => {
  const greensParsed = parseOsmGreens(orchard.greens as OsmGreenElement[]);
  const g = greensParsed.find((x) => x.outline && x.outline.length >= 3)!;

  it('returns the green whose outline contains the click', () => {
    expect(findGreenAt({ lat: g.lat, lng: g.lng }, greensParsed)?.id).toBe(g.id);
  });

  it('returns nothing when the click is far from every green', () => {
    expect(findGreenAt({ lat: g.lat + 0.01, lng: g.lng }, greensParsed)).toBeNull();
  });
});
