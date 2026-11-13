import { haversineMeters, initialBearingDeg, metersToYards } from '../utils/geoUtils';

describe('geoUtils', () => {
  it('measures one degree of latitude as about 111 km', () => {
    expect(haversineMeters(45, -122, 46, -122)).toBeGreaterThan(111000);
    expect(haversineMeters(45, -122, 46, -122)).toBeLessThan(111400);
  });

  it('returns 0 degrees for a point due north', () => {
    expect(initialBearingDeg(45, -122, 45.001, -122)).toBeCloseTo(0, 5);
  });

  it('returns 90 degrees for a point due east', () => {
    expect(initialBearingDeg(45, -122, 45, -121.999)).toBeCloseTo(90, 0);
  });

  it('converts meters to yards', () => {
    expect(metersToYards(100)).toBe(109);
  });
});
