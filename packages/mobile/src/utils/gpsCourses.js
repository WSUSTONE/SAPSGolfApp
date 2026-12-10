// GPS course list: OpenGolfAPI results plus our own courses that have approved
// greens but no OpenGolfAPI listing (e.g. Pacific Dunes, which OpenGolfAPI lacks).

const NEARBY_MILES = 30;

function distanceMiles(a, b) {
  const R = 3958.8;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Course rows (with their approved greens) → list items shaped like OpenGolfAPI results. */
function toListItems(rows, here) {
  return (rows || [])
    .filter((r) => r.latitude != null && r.longitude != null)
    .map((r) => ({
      id: `saps:${r.id}`,
      saps_course_id: r.id,
      course_name: r.name,
      city: r.city,
      state: r.state,
      lat: r.latitude,
      lng: r.longitude,
      holes: (r.course_greens || []).length || null,
      par: null,
      distance_mi: here ? distanceMiles(here, { lat: r.latitude, lng: r.longitude }) : null,
    }));
}

/**
 * Merge our courses into OpenGolfAPI results. Nearby (no query): ours within
 * NEARBY_MILES. Search: ours whose name contains the query. Sorted by distance
 * when known.
 */
function mergeCourses(apiCourses, ourItems, { query = '', here = null } = {}) {
  const q = query.trim().toLowerCase();
  const ours = ourItems.filter((c) => (q
    ? (c.course_name || '').toLowerCase().includes(q)
    : here != null && c.distance_mi != null && c.distance_mi <= NEARBY_MILES));
  const merged = [...ours, ...(apiCourses || [])];
  if (here) {
    merged.sort((a, b) => (a.distance_mi ?? Infinity) - (b.distance_mi ?? Infinity));
  }
  return merged;
}

module.exports = { distanceMiles, toListItems, mergeCourses, NEARBY_MILES };
