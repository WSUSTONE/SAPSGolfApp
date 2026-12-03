import React from 'react';
import { MapContainer, TileLayer, Polygon, Tooltip, CircleMarker, useMapEvents } from 'react-leaflet';
import type { LatLngExpression, LatLngBoundsExpression } from 'leaflet';
import 'leaflet/dist/leaflet.css';

export interface PreviewHole {
  holeNumber: number;
  greenLat: number;
  greenLng: number;
  outline: Array<{ lat: number; lng: number }> | null;
}

interface GreenMapPreviewProps {
  holes: PreviewHole[];
  height?: number;
  /** When set, clicking the map reports the point (used to place a green by hand). */
  onMapClick?: (lat: number, lng: number) => void;
}

function ClickHandler({ onMapClick }: { onMapClick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onMapClick(e.latlng.lat, e.latlng.lng) });
  return null;
}

const GreenMapPreview: React.FC<GreenMapPreviewProps> = ({ holes, height = 420, onMapClick }) => {
  if (holes.length === 0) return null;

  const points: LatLngExpression[] = holes.flatMap((h) =>
    h.outline ? h.outline.map((p) => [p.lat, p.lng] as LatLngExpression) : [[h.greenLat, h.greenLng] as LatLngExpression]
  );
  const bounds = points as LatLngBoundsExpression;
  const center: LatLngExpression = [holes[0].greenLat, holes[0].greenLng];

  return (
    <div style={{ height, width: '100%', borderRadius: 8, overflow: 'hidden', marginBottom: 16, cursor: onMapClick ? 'crosshair' : undefined }}>
      <MapContainer
        bounds={bounds}
        boundsOptions={{ padding: [24, 24] }}
        center={center}
        zoom={16}
        scrollWheelZoom
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        {onMapClick && <ClickHandler onMapClick={onMapClick} />}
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
