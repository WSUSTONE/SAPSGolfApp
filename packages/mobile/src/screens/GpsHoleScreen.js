import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Alert,
} from 'react-native';
import * as Location from 'expo-location';
import { useTheme } from '../contexts/ThemeContext';
import { Spacing, Typography, BorderRadius } from '../styles/CommonStyles';

const OPENGOLF_BASE = 'https://api.opengolfapi.org/api/v1';
const GPS_INTERVAL_MS = 4000;

function metersToYards(m) {
  return Math.round(m / 0.9144);
}

function bearingToArrow(deg) {
  // 16-direction compass
  const dirs = ['↑','↗','→','↘','↓','↙','←','↖'];
  return dirs[Math.round(deg / 45) % 8];
}

export default function GpsHoleScreen({ route, navigation }) {
  const { courseId, courseName, courseLocation } = route.params;
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [currentHole, setCurrentHole] = useState(1);
  const [holeCount, setHoleCount] = useState(18);
  const [greens, setGreens] = useState({}); // { featureId: { center, hole_ref } }
  const [holeFeatures, setHoleFeatures] = useState({}); // hole_num → featureId
  const [loadingFeatures, setLoadingFeatures] = useState(true);
  const [featuresError, setFeaturesError] = useState(null);

  const [gpsPos, setGpsPos] = useState(null);
  const [distance, setDistance] = useState(null); // yards
  const [bearing, setBearing] = useState(null);   // degrees
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState(null);

  const locationSub = useRef(null);

  // ── Load course green features ──────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      setLoadingFeatures(true);
      setFeaturesError(null);
      try {
        // Fetch all features for this course
        const res = await fetch(`${OPENGOLF_BASE}/features?course=${courseId}`);
        const data = await res.json();
        const features = data.features || [];

        // Also fetch hole count
        const courseRes = await fetch(`${OPENGOLF_BASE}/courses/${courseId}`);
        const courseData = await courseRes.json();
        if (courseData.holes) setHoleCount(courseData.holes);

        // Index greens by their ref tag (hole number)
        // Tags like "ref=1" or "golf=green" with ref indicate the hole
        const greenMap = {};
        const holeMap = {};
        let greenIdx = 0;

        features.forEach((f) => {
          const isGreen = f.tags?.some((t) => t === 'golf=green');
          if (!isGreen) return;

          // Try to find hole number from ref tag
          const refTag = f.tags?.find((t) => t.startsWith('ref='));
          const holeNum = refTag ? parseInt(refTag.replace('ref=', ''), 10) : null;

          greenMap[f.id] = {
            id: f.id,
            center: f.center,
            holeNum,
          };

          if (holeNum && !isNaN(holeNum)) {
            holeMap[holeNum] = f.id;
          } else {
            // No ref tag — assign sequentially as a fallback
            greenIdx++;
            holeMap[greenIdx] = f.id;
          }
        });

        setGreens(greenMap);
        setHoleFeatures(holeMap);
      } catch (err) {
        setFeaturesError('Failed to load course green data.');
      } finally {
        setLoadingFeatures(false);
      }
    })();
  }, [courseId]);

  // ── GPS subscription ────────────────────────────────────────────────────────
  useEffect(() => {
    let active = true;

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setGpsError('Location permission required.');
        return;
      }

      setGpsLoading(true);
      try {
        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        if (active) setGpsPos(loc.coords);
      } finally {
        if (active) setGpsLoading(false);
      }

      // Poll every few seconds while screen is open
      locationSub.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: GPS_INTERVAL_MS, distanceInterval: 2 },
        (loc) => { if (active) setGpsPos(loc.coords); }
      );
    })();

    return () => {
      active = false;
      locationSub.current?.remove();
    };
  }, []);

  // ── Fetch distance from API whenever hole or GPS changes ───────────────────
  const fetchDistance = useCallback(async (hole, pos) => {
    if (!pos) return;
    const featureId = holeFeatures[hole];
    if (!featureId) {
      setDistance(null);
      setBearing(null);
      return;
    }
    try {
      const { latitude: lat, longitude: lng } = pos;
      const res = await fetch(
        `${OPENGOLF_BASE}/features/${featureId}/bearing?lat=${lat}&lng=${lng}`
      );
      const data = await res.json();
      if (data.bearing) {
        setDistance(metersToYards(data.bearing.distance_m));
        setBearing(data.bearing.bearing_deg);
      }
    } catch {
      // silent — keep showing last known distance
    }
  }, [holeFeatures]);

  useEffect(() => {
    if (!loadingFeatures && gpsPos) {
      fetchDistance(currentHole, gpsPos);
    }
  }, [currentHole, gpsPos, loadingFeatures, fetchDistance]);

  const changeHole = (dir) => {
    setCurrentHole((h) => {
      const next = Math.min(holeCount, Math.max(1, h + dir));
      setDistance(null);
      setBearing(null);
      return next;
    });
  };

  // ── Distance display color ──────────────────────────────────────────────────
  const distColor = () => {
    if (distance == null) return colors.textSecondary;
    if (distance < 100) return colors.error;      // wedge range
    if (distance < 150) return colors.warning;    // short iron
    return colors.primary;                         // normal
  };

  // ── Green data for current hole ────────────────────────────────────────────
  const currentFeatureId = holeFeatures[currentHole];
  const currentGreen = currentFeatureId ? greens[currentFeatureId] : null;
  const hasGreenData = !!currentGreen;

  return (
    <View style={styles.container}>
      {/* Hole Navigation Bar */}
      <View style={styles.holeNav}>
        <TouchableOpacity
          style={[styles.holeNavBtn, currentHole <= 1 && styles.holeNavBtnDisabled]}
          onPress={() => changeHole(-1)}
          disabled={currentHole <= 1}
        >
          <Text style={styles.holeNavBtnText}>‹ Prev</Text>
        </TouchableOpacity>

        <View style={styles.holeNavCenter}>
          <Text style={styles.holeNumLabel}>HOLE</Text>
          <Text style={styles.holeNum}>{currentHole}</Text>
          <Text style={styles.holeTotal}>of {holeCount}</Text>
        </View>

        <TouchableOpacity
          style={[styles.holeNavBtn, currentHole >= holeCount && styles.holeNavBtnDisabled]}
          onPress={() => changeHole(1)}
          disabled={currentHole >= holeCount}
        >
          <Text style={styles.holeNavBtnText}>Next ›</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Distance Card */}
        <View style={styles.distanceCard}>
          {loadingFeatures || gpsLoading ? (
            <View style={styles.distanceLoading}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.distanceLoadingText}>
                {loadingFeatures ? 'Loading course data…' : 'Getting GPS fix…'}
              </Text>
            </View>
          ) : !hasGreenData ? (
            <View style={styles.noDataBox}>
              <Text style={styles.noDataIcon}>📍</Text>
              <Text style={styles.noDataText}>No green data for hole {currentHole}</Text>
              <Text style={styles.noDataSub}>OpenStreetMap may not have this hole mapped yet.</Text>
            </View>
          ) : distance == null ? (
            <View style={styles.distanceLoading}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.distanceLoadingText}>Calculating distance…</Text>
            </View>
          ) : (
            <>
              <Text style={styles.distanceLabel}>TO THE GREEN</Text>
              <View style={styles.distanceRow}>
                {bearing != null && (
                  <Text style={[styles.bearingArrow, { color: distColor() }]}>
                    {bearingToArrow(bearing)}
                  </Text>
                )}
                <Text style={[styles.distanceNumber, { color: distColor() }]}>{distance}</Text>
                <Text style={styles.distanceUnit}>yds</Text>
              </View>
              {bearing != null && (
                <Text style={styles.bearingText}>{Math.round(bearing)}° · {bearingToArrow(bearing)}</Text>
              )}
            </>
          )}
        </View>

        {/* GPS Status */}
        <View style={styles.gpsRow}>
          <View style={[styles.gpsDot, { backgroundColor: gpsPos ? colors.success : colors.textLight }]} />
          <Text style={styles.gpsText}>
            {gpsError
              ? gpsError
              : gpsPos
              ? `GPS locked · ±${Math.round(gpsPos.accuracy || 0)}m accuracy`
              : 'Acquiring GPS…'}
          </Text>
        </View>

        {gpsError && (
          <Text style={styles.errorText}>{gpsError}</Text>
        )}
        {featuresError && (
          <Text style={styles.errorText}>{featuresError}</Text>
        )}

        {/* Quick hole jump */}
        <View style={styles.holeGrid}>
          {Array.from({ length: holeCount }, (_, i) => i + 1).map((h) => (
            <TouchableOpacity
              key={h}
              style={[styles.holeChip, currentHole === h && { backgroundColor: colors.primary }]}
              onPress={() => { setCurrentHole(h); setDistance(null); setBearing(null); }}
            >
              <Text style={[styles.holeChipText, currentHole === h && { color: colors.textOnPrimary }]}>
                {h}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Green center coords (debug info) */}
        {currentGreen?.center && (
          <View style={styles.debugBox}>
            <Text style={styles.debugText}>
              Green center: {currentGreen.center.lat.toFixed(5)}, {currentGreen.center.lng.toFixed(5)}
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundSecondary,
  },
  holeNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.cardBackground,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderLight,
  },
  holeNavBtn: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  holeNavBtnDisabled: {
    opacity: 0.3,
  },
  holeNavBtnText: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: colors.primary,
  },
  holeNavCenter: {
    alignItems: 'center',
  },
  holeNumLabel: {
    fontSize: Typography.xs,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 1,
  },
  holeNum: {
    fontSize: 40,
    fontWeight: '800',
    color: colors.textPrimary,
    lineHeight: 44,
  },
  holeTotal: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
  },
  content: {
    padding: Spacing.md,
    gap: Spacing.md,
  },
  distanceCard: {
    backgroundColor: colors.cardBackground,
    borderRadius: BorderRadius.xl,
    padding: Spacing.xxxl,
    alignItems: 'center',
    minHeight: 160,
    justifyContent: 'center',
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  distanceLabel: {
    fontSize: Typography.xs,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 1.5,
    marginBottom: Spacing.sm,
  },
  distanceRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.xs,
  },
  bearingArrow: {
    fontSize: 48,
    fontWeight: '300',
    marginBottom: 4,
  },
  distanceNumber: {
    fontSize: 80,
    fontWeight: '800',
    lineHeight: 88,
  },
  distanceUnit: {
    fontSize: Typography.xl,
    color: colors.textSecondary,
    fontWeight: '600',
    marginBottom: 10,
  },
  bearingText: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    marginTop: Spacing.xs,
  },
  distanceLoading: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  distanceLoadingText: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
  },
  noDataBox: {
    alignItems: 'center',
    gap: Spacing.xs,
  },
  noDataIcon: {
    fontSize: 32,
  },
  noDataText: {
    fontSize: Typography.md,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  noDataSub: {
    fontSize: Typography.sm,
    color: colors.textLight,
    textAlign: 'center',
  },
  gpsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    justifyContent: 'center',
  },
  gpsDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  gpsText: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
  },
  errorText: {
    fontSize: Typography.sm,
    color: colors.error,
    textAlign: 'center',
  },
  holeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    justifyContent: 'center',
    marginTop: Spacing.sm,
  },
  holeChip: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  holeChipText: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  debugBox: {
    backgroundColor: colors.backgroundTertiary,
    borderRadius: BorderRadius.sm,
    padding: Spacing.sm,
  },
  debugText: {
    fontSize: 11,
    color: colors.textLight,
    textAlign: 'center',
    fontFamily: 'monospace',
  },
});
