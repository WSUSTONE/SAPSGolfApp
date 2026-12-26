'use strict';

const { distanceMiles, toListItems, mergeCourses } = require('../utils/gpsCourses');

const bandon = { lat: 43.1986, lng: -124.3909 };
const rows = [
  { id: 'pd', name: 'Pacific Dunes', city: 'Bandon', state: 'OR', latitude: 43.199, longitude: -124.393,
    course_greens: Array.from({ length: 18 }, (_, i) => ({ hole_number: i + 1 })) },
  { id: 'far', name: 'Far Course', city: 'Portland', state: 'OR', latitude: 45.52, longitude: -122.68, course_greens: [] },
  { id: 'nowhere', name: 'No Location', latitude: null, longitude: null, course_greens: [] },
];
const api = [
  { id: 'trails', course_name: 'Bandon Trails', distance_mi: 1.0 },
  { id: 'coos', course_name: 'Coos Golf Club', distance_mi: 11.9 },
];

describe('gpsCourses', () => {
  it('measures distance in miles', () => {
    expect(distanceMiles(bandon, bandon)).toBe(0);
    expect(distanceMiles(bandon, { lat: 45.52, lng: -122.68 })).toBeGreaterThan(150);
  });

  it('maps our courses and skips ones without a location', () => {
    const items = toListItems(rows, bandon);
    expect(items.map((i) => i.saps_course_id)).toEqual(['pd', 'far']);
    expect(items[0]).toMatchObject({ id: 'saps:pd', course_name: 'Pacific Dunes', holes: 18, par: null });
    expect(items[0].distance_mi).toBeLessThan(1);
  });

  it('adds nearby courses of ours, sorted by distance', () => {
    const merged = mergeCourses(api, toListItems(rows, bandon), { here: bandon });
    expect(merged.map((c) => c.course_name)).toEqual(['Pacific Dunes', 'Bandon Trails', 'Coos Golf Club']);
  });

  it('adds our courses that match a search', () => {
    const merged = mergeCourses([], toListItems(rows, null), { query: 'pacific' });
    expect(merged.map((c) => c.course_name)).toEqual(['Pacific Dunes']);
    expect(mergeCourses([], toListItems(rows, null), { query: '' })).toEqual([]);
  });
});
