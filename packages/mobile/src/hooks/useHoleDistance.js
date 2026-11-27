import { useEffect, useState } from 'react';
import * as Location from 'expo-location';
import { supabase } from '../config/supabase';
import { haversineMeters, initialBearingDeg, metersToYards, outlineDistancesYards } from '../utils/geoUtils';

const GPS_INTERVAL_MS = 4000;

export function useHoleDistance(courseId, holeNumber) {
  const [greens, setGreens] = useState(null);
  const [gps, setGps] = useState(null);
  const [status, setStatus] = useState('idle');

  useEffect(() => {
    if (!courseId) return;
    let cancelled = false;
    setStatus('loading');
    supabase
      .from('course_greens')
      .select('hole_number, green_lat, green_lng, green_outline')
      .eq('course_id', courseId)
      .eq('status', 'approved')
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setStatus('error');
          return;
        }
        if (!data || data.length === 0) {
          setGreens({});
          setStatus('no-greens');
          return;
        }
        const map = {};
        data.forEach((row) => {
          map[row.hole_number] = { lat: row.green_lat, lng: row.green_lng, outline: row.green_outline };
        });
        setGreens(map);
      });
    return () => { cancelled = true; };
  }, [courseId]);

  useEffect(() => {
    if (!courseId) return;
    let subscription = null;
    let cancelled = false;
    (async () => {
      const { status: permission } = await Location.requestForegroundPermissionsAsync();
      if (permission !== 'granted') {
        if (!cancelled) setStatus('no-permission');
        return;
      }
      const sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: GPS_INTERVAL_MS, distanceInterval: 2 },
        (loc) => { if (!cancelled) setGps(loc.coords); }
      );
      // Leaving the screen before the watch starts must not leave it running.
      if (cancelled) sub.remove(); else subscription = sub;
    })();
    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [courseId]);

  const green = greens?.[holeNumber];

  let distance = null;
  let resolvedStatus = status;
  if (greens && Object.keys(greens).length > 0) {
    if (!green) {
      resolvedStatus = 'no-green';
    } else if (gps) {
      const meters = haversineMeters(gps.latitude, gps.longitude, green.lat, green.lng);
      const edges = outlineDistancesYards(green.outline, gps.latitude, gps.longitude);
      distance = {
        yards: metersToYards(meters),
        bearing: initialBearingDeg(gps.latitude, gps.longitude, green.lat, green.lng),
        front: edges?.front ?? null,
        back: edges?.back ?? null,
      };
      resolvedStatus = 'ready';
    } else {
      resolvedStatus = 'waiting-gps';
    }
  }

  return { status: resolvedStatus, distance, accuracy: gps?.accuracy ?? null };
}
