const KEYED_IMAGERY_URL = 'https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const PUBLIC_IMAGERY_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

export function imageryTileUrl(imageryKey) {
  return imageryKey
    ? `${KEYED_IMAGERY_URL}?token=${encodeURIComponent(imageryKey)}`
    : PUBLIC_IMAGERY_URL;
}

export function buildHoleMapHtml({ outline, center, tee, gps, holeNumber, imageryKey }) {
  const data = JSON.stringify({ outline, center, tee, gps, holeNumber, imageryUrl: imageryTileUrl(imageryKey) });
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
    touchRotate: false,
    maxZoom: 21
  }).setView([center.lat, center.lng], 18);

  // Satellite imagery is the default; the street map stays available.
  // Esri tiles past zoom 19 are upscaled from 19.
  var satellite = L.tileLayer(DATA.imageryUrl, {
    maxNativeZoom: 19,
    maxZoom: 21,
    attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics | Green data &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  });
  var streets = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxNativeZoom: 19,
    maxZoom: 21,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  });
  satellite.addTo(map);
  L.control.layers({ 'Satellite': satellite, 'Map': streets }, null, { position: 'topright' }).addTo(map);

  var bounds = [];
  var greenShape = null;
  var satelliteFailed = false;

  // Outline only over satellite imagery; filled on the street map or if the
  // imagery doesn't load, so the green stays visible.
  function styleGreen() {
    if (!greenShape) return;
    var onSatellite = map.hasLayer(satellite) && !satelliteFailed;
    greenShape.setStyle(onSatellite
      ? { color: '#ffffff', fillOpacity: 0 }
      : { color: '#0369a1', fillOpacity: 0.35 });
  }
  satellite.on('tileerror', function () { satelliteFailed = true; styleGreen(); });
  map.on('baselayerchange', styleGreen);
  if (DATA.outline && DATA.outline.length) {
    var ring = DATA.outline.map(function (p) { return [p.lat, p.lng]; });
    greenShape = L.polygon(ring, { color: '#ffffff', weight: 2, fillColor: '#22c55e', fillOpacity: 0 }).addTo(map);
    ring.forEach(function (pt) { bounds.push(pt); });
  } else {
    L.circleMarker([center.lat, center.lng], { radius: 6, color: '#dc2626' }).addTo(map);
    bounds.push([center.lat, center.lng]);
  }
  styleGreen();
  L.marker([center.lat, center.lng]).addTo(map).bindTooltip('Green ' + DATA.holeNumber);
  if (DATA.tee) {
    L.circleMarker([DATA.tee.lat, DATA.tee.lng], { radius: 7, color: '#111827', fillColor: '#ffffff', fillOpacity: 1, weight: 2 })
      .addTo(map).bindTooltip('Tee');
    bounds.push([DATA.tee.lat, DATA.tee.lng]);
  }

  var me = DATA.gps ? { lat: DATA.gps.latitude, lng: DATA.gps.longitude } : null;
  var meMarker = null;
  var lastTap = null;
  function placeMeMarker() {
    if (!me) return;
    if (meMarker) {
      meMarker.setLatLng([me.lat, me.lng]);
    } else {
      meMarker = L.circleMarker([me.lat, me.lng], { radius: 7, color: '#ffffff', weight: 2, fillColor: '#2563eb', fillOpacity: 1 })
        .addTo(map).bindTooltip('You');
    }
  }
  placeMeMarker();

  if (bounds.length > 1) {
    map.fitBounds(bounds, { padding: [24, 24], maxZoom: 20 });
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
    var line = L.polyline([[me.lat, me.lng], [greenPt.lat, greenPt.lng]], { color: '#ffffff', weight: 2, dashArray: '4 6' }).addTo(map);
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

  var bearingText = DATA.tee ? ' · hole bearing ' + Math.round(holeBearing) + '°' : '';
  function drawDefault() {
    clearPick();
    drawDirect();
    document.getElementById('hint').textContent = (me
      ? 'You → green ' + yards(me, greenPt) + ' yds · tap anywhere to split the line'
      : 'Tap anywhere to measure to the green') + bearingText;
  }
  drawDefault();

  map.on('click', function (e) {
    lastTap = { lat: e.latlng.lat, lng: e.latlng.lng };
    drawSplit(lastTap);
  });

  // Called by the app on every GPS fix; moves the dot and redraws the lines
  // without reloading the page, so zoom and the tapped point are kept.
  window.setMe = function (lat, lng) {
    me = { lat: lat, lng: lng };
    placeMeMarker();
    if (lastTap) drawSplit(lastTap); else drawDefault();
  };
</script>
</body>
</html>`;
}
