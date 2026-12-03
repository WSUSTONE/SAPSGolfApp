import React, { useEffect } from 'react';
import { MapContainer, TileLayer, Polygon, Tooltip, CircleMarker, useMap, useMapEvents } from 'react-leaflet';
import type { LatLngExpression, LatLngBoundsExpression } from 'leaflet';
import 'leaflet/dist/leaflet.css';

export interface PreviewHole {
  holeNumber: number;
  greenLat: number;
  greenLng: number;
  outline: Array<{ lat: number; lng: number }> | null;
}

export interface PreviewGreen {
  id: number;
  lat: number;
  lng: number;
  outline: Array<{ lat: number; lng: number }> | null;
}

interface GreenMapPreviewProps {
  holes: PreviewHole[];
  /** Greens from OpenStreetMap that no hole uses yet (drawn grey, clickable to assign). */
  otherGreens?: PreviewGreen[];
  height?: number;
  /** When set, clicking the map reports the point (used to assign or place a green by hand). */
  onMapClick?: (lat: number, lng: number) => void;
  /** Changing this re-fits the map to the greens (e.g. when another course is picked). */
  fitKey?: string;
}

function ClickHandler({ onMapClick }: { onMapClick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onMapClick(e.latlng.lat, e.latlng.lng) });
  return null;
}

// The map is created while the dialog is still animating open, so its first size and
// fit are wrong; re-measure and fit once the dialog has settled.
function FitToGreens({ bounds, fitKey }: { bounds: LatLngBoundsExpression; fitKey?: string }) {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => {
      map.invalidateSize();
      map.fitBounds(bounds, { padding: [24, 24], maxZoom: 18 });
    }, 300);
    return () => clearTimeout(t);
    // Fit on open and when the course changes, not on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, fitKey]);
  return null;
}

const toLatLngs = (g: { lat?: number; lng?: number; greenLat?: number; greenLng?: number; outline: Array<{ lat: number; lng: number }> | null }) =>
  g.outline
    ? g.outline.map((p) => [p.lat, p.lng] as LatLngExpression)
    : [[(g.greenLat ?? g.lat) as number, (g.greenLng ?? g.lng) as number] as LatLngExpression];

const GreenMapPreview: React.FC<GreenMapPreviewProps> = ({ holes, otherGreens = [], height = 420, onMapClick, fitKey }) => {
  if (holes.length === 0 && otherGreens.length === 0) return null;

  const points: LatLngExpression[] = [...holes.flatMap(toLatLngs), ...otherGreens.flatMap(toLatLngs)];
  const bounds = points as LatLngBoundsExpression;
  const first = holes[0] ? [holes[0].greenLat, holes[0].greenLng] : [otherGreens[0].lat, otherGreens[0].lng];

  return (
    <div style={{ height, width: '100%', borderRadius: 8, overflow: 'hidden', marginBottom: 16, cursor: onMapClick ? 'crosshair' : undefined }}>
      <MapContainer
        bounds={bounds}
        boundsOptions={{ padding: [24, 24] }}
        center={first as LatLngExpression}
        zoom={16}
        maxZoom={20}
        scrollWheelZoom
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxNativeZoom={19}
          maxZoom={20}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        <FitToGreens bounds={bounds} fitKey={fitKey} />
        {/* Clicks on green shapes bubble up to the map, so one handler covers both. */}
        {onMapClick && <ClickHandler onMapClick={onMapClick} />}
        {otherGreens.map((g) =>
          g.outline ? (
            <Polygon
              key={`other-${g.id}`}
              positions={g.outline.map((p) => [p.lat, p.lng] as LatLngExpression)}
              pathOptions={{ color: '#64748b', weight: 2, dashArray: '4 4', fillOpacity: 0.15 }}
            >
              <Tooltip sticky>Unassigned green</Tooltip>
            </Polygon>
          ) : null
        )}
        {holes.map((h, i) =>
          h.outline ? (
            <Polygon
              key={`${h.holeNumber}-${i}`}
              positions={h.outline.map((p) => [p.lat, p.lng] as LatLngExpression)}
              pathOptions={{ color: '#0369a1', weight: 2, fillOpacity: 0.35 }}
            >
              <Tooltip sticky>Hole {h.holeNumber}</Tooltip>
            </Polygon>
          ) : (
            <CircleMarker
              key={`${h.holeNumber}-${i}`}
              center={[h.greenLat, h.greenLng]}
              radius={6}
              pathOptions={{ color: '#dc2626' }}
            >
              <Tooltip>Hole {h.holeNumber}</Tooltip>
            </CircleMarker>
          )
        )}
      </MapContainer>
    </div>
  );
};

export default GreenMapPreview;
