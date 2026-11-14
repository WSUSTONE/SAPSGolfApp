import fixture from './fixtures/heronLakesOsm.json';
import {
  OsmGreenElement,
  OsmHoleElement,
  pairHolesToGreens,
  parseOsmGreens,
  parseOsmHoles,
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

describe('pairHolesToGreens edge cases', () => {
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
