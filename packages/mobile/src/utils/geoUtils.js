export function haversineMeters(aLat, aLng, bLat, bLng) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

export function initialBearingDeg(fromLat, fromLng, toLat, toLng) {
  const toRad = (d) => (d * Math.PI) / 180;
  const toDeg = (r) => ((r * 180) / Math.PI + 360) % 360;
  const dLng = toRad(toLng - fromLng);
  const y = Math.sin(dLng) * Math.cos(toRad(toLat));
  const x =
    Math.cos(toRad(fromLat)) * Math.sin(toRad(toLat)) -
    Math.sin(toRad(fromLat)) * Math.cos(toRad(toLat)) * Math.cos(dLng);
  return toDeg(Math.atan2(y, x));
}

export function metersToYards(m) {
  return Math.round(m / 0.9144);
}

export function outlineDistancesYards(outline, lat, lng) {
  if (!outline || outline.length === 0) return null;
  let front = Infinity;
  let back = -Infinity;
  outline.forEach((p) => {
    const m = haversineMeters(lat, lng, p.lat, p.lng);
    if (m < front) front = m;
    if (m > back) back = m;
  });
  return { front: metersToYards(front), back: metersToYards(back) };
}
