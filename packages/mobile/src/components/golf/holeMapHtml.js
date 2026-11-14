export function buildHoleMapHtml({ outline, center, tee, gps, holeNumber }) {
  const data = JSON.stringify({ outline, center, tee, gps, holeNumber });
  return `<!doctype html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<style>
  html, body, #map { height: 100%; margin: 0; padding: 0; }
  .yardage {
    background: rgba(15, 23, 42, 0.85); color: #fff; font: 600 14px -apple-system, sans-serif;
    padding: 4px 8px; border-radius: 6px; white-space: nowrap;
  }
  .hint {
    position: absolute; bottom: 12px; left: 12px; right: 12px; z-index: 1000;
    background: rgba(255,255,255,0.92); color: #0f172a; font: 13px -apple-system, sans-serif;
    padding: 8px 10px; border-radius: 8px; text-align: center;
  }
</style>
</head>
<body>
<div id="map"></div>
<div class="hint" id="hint">Tap the map to measure from your position</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script src="https://unpkg.com/leaflet-rotate@0.6.0/dist/leaflet-rotate-src.js"></script>
<script>
  var DATA = ${data};
  var YARDS_PER_METER = 1 / 0.9144;

  function haversineMeters(a, b) {
    var R = 6371000, toRad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * toRad, dLng = (b.lng - a.lng) * toRad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  function bearingDeg(a, b) {
    var toRad = Math.PI / 180;
    var dLng = (b.lng - a.lng) * toRad;
    var y = Math.sin(dLng) * Math.cos(b.lat * toRad);
    var x = Math.cos(a.lat * toRad) * Math.sin(b.lat * toRad) -
      Math.sin(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.cos(dLng);
    return (Math.atan2(y, x) / toRad + 360) % 360;
  }

  var center = DATA.center;
  var holeBearing = DATA.tee ? bearingDeg(DATA.tee, center) : 0;
  var mapBearing = (holeBearing + 180) % 360;
  var map = L.map('map', {
    zoomControl: true,
    rotate: true,
    bearing: mapBearing,
    rotateControl: false,
    shiftKeyRotate: false,
    pitchDrag: false,
    touchRotate: false
  }).setView([center.lat, center.lng], 18);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);

  var bounds = [];
  if (DATA.outline && DATA.outline.length) {
    var ring = DATA.outline.map(function (p) { return [p.lat, p.lng]; });
    L.polygon(ring, { color: '#0369a1', weight: 2, fillOpacity: 0.35 }).addTo(map);
    ring.forEach(function (pt) { bounds.push(pt); });
  } else {
    L.circleMarker([center.lat, center.lng], { radius: 6, color: '#dc2626' }).addTo(map);
    bounds.push([center.lat, center.lng]);
  }
  L.marker([center.lat, center.lng]).addTo(map).bindTooltip('Green ' + DATA.holeNumber);
  if (DATA.tee) {
    L.circleMarker([DATA.tee.lat, DATA.tee.lng], { radius: 7, color: '#111827', fillColor: '#ffffff', fillOpacity: 1, weight: 2 })
      .addTo(map).bindTooltip('Tee');
    bounds.push([DATA.tee.lat, DATA.tee.lng]);
  }

  var me = DATA.gps ? { lat: DATA.gps.latitude, lng: DATA.gps.longitude } : null;
  if (me) {
    L.circleMarker([me.lat, me.lng], { radius: 7, color: '#2563eb', fillColor: '#2563eb', fillOpacity: 1 })
      .addTo(map).bindTooltip('You');
  }

  if (bounds.length > 1) {
    map.fitBounds(bounds, { padding: [24, 24], maxZoom: 19 });
  }

  var greenPt = { lat: center.lat, lng: center.lng };
  var pickLayers = [];

  function yardsLabel(a, b, text) {
    var mid = [(a.lat + b.lat) / 2, (a.lng + b.lng) / 2];
    return L.marker(mid, {
      icon: L.divIcon({ className: '', html: '<div class="yardage">' + text + '</div>', iconSize: null })
    });
  }

  function yards(a, b) {
    return Math.round(haversineMeters(a, b) * YARDS_PER_METER);
  }

  function clearPick() {
    pickLayers.forEach(function (layer) { map.removeLayer(layer); });
    pickLayers = [];
  }

  function drawDirect() {
    if (!me) return;
    var line = L.polyline([[me.lat, me.lng], [greenPt.lat, greenPt.lng]], { color: '#64748b', weight: 2, dashArray: '4 6' }).addTo(map);
    var label = yardsLabel(me, greenPt, yards(me, greenPt) + ' yds').addTo(map);
    pickLayers.push(line, label);
  }

  function drawSplit(tap) {
    clearPick();
    var segments = [];
    if (me) {
      segments.push([me, tap, yards(me, tap)]);
    }
    segments.push([tap, greenPt, yards(tap, greenPt)]);
    segments.forEach(function (seg) {
      var line = L.polyline([[seg[0].lat, seg[0].lng], [seg[1].lat, seg[1].lng]], { color: '#f59e0b', weight: 3 }).addTo(map);
      var label = yardsLabel(seg[0], seg[1], seg[2] + ' yds').addTo(map);
      pickLayers.push(line, label);
    });
    var dot = L.circleMarker([tap.lat, tap.lng], { radius: 5, color: '#f59e0b', fillColor: '#f59e0b', fillOpacity: 1 }).addTo(map);
    pickLayers.push(dot);
    var totalText = me ? 'You → point ' + yards(me, tap) + ' yds · point → green ' + yards(tap, greenPt) + ' yds' : 'Point → green ' + yards(tap, greenPt) + ' yds';
    document.getElementById('hint').textContent = totalText + ' · tap to move';
  }

  drawDirect();
  var bearingText = DATA.tee ? ' · hole bearing ' + Math.round(holeBearing) + '°' : '';
  document.getElementById('hint').textContent = (me
    ? 'You → green ' + yards(me, greenPt) + ' yds · tap anywhere to split the line'
    : 'Tap anywhere to measure to the green') + bearingText;

  map.on('click', function (e) {
    drawSplit({ lat: e.latlng.lat, lng: e.latlng.lng });
  });
</script>
</body>
</html>`;
}
