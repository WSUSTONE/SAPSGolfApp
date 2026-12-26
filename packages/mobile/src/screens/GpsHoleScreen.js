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
  const dirs = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
  return dirs[Math.round(deg / 45) % 8];
}

function relToPar(score, par) {
  if (score == null || par == null) return null;
  const diff = score - par;
  if (diff === 0) return 'Even';
  return diff > 0 ? `+${diff}` : `${diff}`;
}

function relColor(score, par, colors) {
  if (score == null || par == null) return colors.textSecondary;
  const diff = score - par;
  if (diff < 0) return colors.error;   // under par = red (app convention)
  if (diff === 0) return colors.info;  // par = blue
  return colors.textPrimary;           // over par = default text
}

import { supabase } from '../config/supabase';
import { useHoleDistance } from '../hooks/useHoleDistance';

export default function GpsHoleScreen({ route, navigation }) {
  // courseId: OpenGolfAPI listing. sapsCourseId (param): our own course with no
  // listing; distances and pars then come from our data only.
  const { courseId, courseName, sapsCourseId: ownCourseId = null } = route.params;
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [currentHole, setCurrentHole] = useState(1);
  const [holeCount, setHoleCount] = useState(18);
  const [holeFeatures, setHoleFeatures] = useState({}); // hole_num → featureId
  const [holePars, setHolePars] = useState({});          // hole_num → par
  const [loadingFeatures, setLoadingFeatures] = useState(true);
  const [featuresError, setFeaturesError] = useState(null);

  const [gpsPos, setGpsPos] = useState(null);
  const [distance, setDistance] = useState(null);
  const [bearing, setBearing] = useState(null);
  const [sapsCourseId, setSapsCourseId] = useState(ownCourseId ?? undefined);

  useEffect(() => {
    if (ownCourseId || !courseId) return undefined;
    let cancelled = false;
    supabase
      .from('courses')
      .select('id')
      // Primary link or one of the course's other OpenGolf listings.
      .or(`opengolf_course_id.eq.${courseId},opengolf_alias_ids.cs.{${courseId}}`)
      .limit(1)
      .maybeSingle()
      .then(({ data }) => { if (!cancelled) setSapsCourseId(data?.id ?? null); });
    return () => { cancelled = true; };
  }, [courseId]);

  const approvedGreens = useHoleDistance(sapsCourseId || null, currentHole);
  const useApproved = !!sapsCourseId;
  const shownDistance = useApproved ? approvedGreens.distance?.yards ?? null : distance;
  const shownBearing = useApproved ? approvedGreens.distance?.bearing ?? null : bearing;
  const shownFront = useApproved ? approvedGreens.distance?.front ?? null : null;
  const shownBack = useApproved ? approvedGreens.distance?.back ?? null : null;
  const noGreenData = useApproved
    ? approvedGreens.status === 'no-green' || approvedGreens.status === 'no-greens'
    : !holeFeatures[currentHole];
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState(null);

  // Scores: { [holeNum]: strokes }
  const [scores, setScores] = useState({});

  const locationSub = useRef(null);

  // ── Set header right button (Scorecard) ────────────────────────────────────
  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity
          onPress={() => navigation.navigate('GpsScorecard', {
            scores,
            holePars,
            holeCount,
            courseName,
            currentHole,
          })}
          style={{ paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs }}
        >
          <Text style={{ fontSize: Typography.md, color: colors.primary, fontWeight: '600' }}>
            📊 Card
          </Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation, scores, holePars, holeCount, courseName, currentHole, colors]);

  // ── Load course green features + par data ──────────────────────────────────
  useEffect(() => {
    (async () => {
      setLoadingFeatures(true);
      setFeaturesError(null);
      if (ownCourseId) {
        // Our course: hole count and pars from course_data (one tee is enough).
        try {
          const { data, error } = await supabase
            .from('course_data')
            .select('hole_number, par')
            .eq('course_id', ownCourseId);
          if (error) throw error;
          const pars = {};
          (data || []).forEach(({ hole_number: h, par }) => { if (par && pars[h] == null) pars[h] = par; });
          const holes = Object.keys(pars).map(Number);
          setHoleCount(holes.length ? Math.max(...holes) : 18);
          setHolePars(pars);
        } catch {
          setFeaturesError('Failed to load course data.');
        } finally {
          setLoadingFeatures(false);
        }
        return;
      }
      try {
        const [featRes, courseRes] = await Promise.all([
          fetch(`${OPENGOLF_BASE}/features?course=${courseId}`),
          fetch(`${OPENGOLF_BASE}/courses/${courseId}`),
        ]);
        const [featData, courseData] = await Promise.all([
          featRes.json(),
          courseRes.json(),
        ]);

        const count = courseData.holes || 18;
        setHoleCount(count);

        // Index greens by hole number (from ref= tag)
        const holeMap = {};
        let greenIdx = 0;
        (featData.features || []).forEach((f) => {
          if (!f.tags?.some((t) => t === 'golf=green')) return;
          const refTag = f.tags?.find((t) => t.startsWith('ref='));
          const holeNum = refTag ? parseInt(refTag.replace('ref=', ''), 10) : null;
          if (holeNum && !isNaN(holeNum)) {
            holeMap[holeNum] = f.id;
          } else {
            greenIdx++;
            holeMap[greenIdx] = f.id;
          }
        });
        setHoleFeatures(holeMap);

        // Fetch par for all holes in one pass
        const pars = {};
        const scorecard = courseData.scorecard || [];
        scorecard.forEach(({ hole, par }) => { if (par) pars[hole] = par; });
        setHolePars(pars);
      } catch {
        setFeaturesError('Failed to load course data.');
      } finally {
        setLoadingFeatures(false);
      }
    })();
  }, [courseId, ownCourseId]);

  // ── GPS subscription ────────────────────────────────────────────────────────
  useEffect(() => {
    let active = true;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { setGpsError('Location permission required.'); return; }
      setGpsLoading(true);
      try {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        if (active) setGpsPos(loc.coords);
      } finally {
        if (active) setGpsLoading(false);
      }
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

  // ── Fetch distance from API when hole or GPS changes ───────────────────────
  const fetchDistance = useCallback(async (hole, pos) => {
    if (!pos) return;
    const featureId = holeFeatures[hole];
    if (!featureId) { setDistance(null); setBearing(null); return; }
    try {
      const { latitude: lat, longitude: lng } = pos;
      const res = await fetch(`${OPENGOLF_BASE}/features/${featureId}/bearing?lat=${lat}&lng=${lng}`);
      const data = await res.json();
      if (data.bearing) {
        setDistance(metersToYards(data.bearing.distance_m));
        setBearing(data.bearing.bearing_deg);
      }
    } catch { /* keep last value */ }
  }, [holeFeatures]);

  useEffect(() => {
    if (!loadingFeatures && gpsPos) fetchDistance(currentHole, gpsPos);
  }, [currentHole, gpsPos, loadingFeatures, fetchDistance]);

  // ── Score helpers ──────────────────────────────────────────────────────────
  const currentScore = scores[currentHole] ?? null;
  const currentPar = holePars[currentHole] ?? null;
  const startScore = currentPar ?? 3;

  const changeScore = (delta) => {
    setScores((prev) => {
      const base = prev[currentHole] ?? startScore;
      const next = Math.max(1, Math.min(15, base + delta));
      return { ...prev, [currentHole]: next };
    });
  };

  const clearScore = () => {
    setScores((prev) => {
      const next = { ...prev };
      delete next[currentHole];
      return next;
    });
  };

  const changeHole = (dir) => {
    setCurrentHole((h) => Math.min(holeCount, Math.max(1, h + dir)));
    setDistance(null);
    setBearing(null);
  };

  // ── Distance color ─────────────────────────────────────────────────────────
  const distColor = () => {
    if (shownDistance == null) return colors.textSecondary;
    if (shownDistance < 100) return colors.error;
    if (shownDistance < 150) return colors.warning;
    return colors.primary;
  };

  const enteredHoles = Object.keys(scores).length;

  return (
    <View style={styles.container}>
      {/* ── Hole navigation bar ─────────────────────────────────── */}
      <View style={styles.holeNav}>
        <TouchableOpacity
          style={[styles.navBtn, currentHole <= 1 && styles.navBtnDisabled]}
          onPress={() => changeHole(-1)}
          disabled={currentHole <= 1}
        >
          <Text style={styles.navBtnText}>‹ Prev</Text>
        </TouchableOpacity>

        <View style={styles.holeNavCenter}>
          <Text style={styles.holeNumLabel}>HOLE</Text>
          <Text style={styles.holeNum}>{currentHole}</Text>
          {currentPar && <Text style={styles.parLabel}>Par {currentPar}</Text>}
        </View>

        <TouchableOpacity
          style={[styles.navBtn, currentHole >= holeCount && styles.navBtnDisabled]}
          onPress={() => changeHole(1)}
          disabled={currentHole >= holeCount}
        >
          <Text style={styles.navBtnText}>Next ›</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* ── GPS Distance card ──────────────────────────────────── */}
        <View style={styles.distanceCard}>
          {loadingFeatures || gpsLoading ? (
            <View style={styles.centered}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.loadingText}>
                {loadingFeatures ? 'Loading course…' : 'Getting GPS fix…'}
              </Text>
            </View>
          ) : noGreenData ? (
            <View style={styles.centered}>
              <Text style={styles.noDataIcon}>📍</Text>
              <Text style={styles.noDataText}>No green data for hole {currentHole}</Text>
              <Text style={styles.noDataSub}>Not mapped in OpenStreetMap yet.</Text>
            </View>
          ) : shownDistance == null ? (
            <View style={styles.centered}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.loadingText}>Calculating…</Text>
            </View>
          ) : (
            <>
              <Text style={styles.distLabel}>TO THE GREEN</Text>
              <View style={styles.distRow}>
                {shownBearing != null && (
                  <Text style={[styles.arrow, { color: distColor() }]}>
                    {bearingToArrow(shownBearing)}
                  </Text>
                )}
                <Text style={[styles.distNumber, { color: distColor() }]}>{shownDistance}</Text>
                <Text style={styles.distUnit}>yds</Text>
              </View>
              {shownBearing != null && (
                <Text style={styles.bearingText}>{Math.round(shownBearing)}°</Text>
              )}
              {(shownFront != null || shownBack != null) && (
                <View style={styles.edgeRow}>
                  <Text style={styles.edgeText}>Front {shownFront ?? '–'}</Text>
                  <Text style={styles.edgeText}>Back {shownBack ?? '–'}</Text>
                </View>
              )}
              {useApproved && (
                <TouchableOpacity
                  style={styles.mapBtn}
                  onPress={() => navigation.navigate('HoleMap', { courseId: sapsCourseId, holeNumber: currentHole })}
                >
                  <Text style={styles.mapBtnText}>View hole map</Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>

        {/* GPS status */}
        <View style={styles.gpsRow}>
          <View style={[styles.gpsDot, { backgroundColor: gpsPos ? colors.success : colors.textLight }]} />
          <Text style={styles.gpsText}>
            {gpsError ?? (gpsPos
              ? `GPS locked · ±${Math.round(gpsPos.accuracy || 0)}m`
              : 'Acquiring GPS…')}
          </Text>
        </View>

        {/* ── Score entry ────────────────────────────────────────── */}
        <View style={styles.scoreCard}>
          <View style={styles.scoreCardHeader}>
            <Text style={styles.scoreCardTitle}>
              Hole {currentHole}{currentPar ? ` · Par ${currentPar}` : ''}
            </Text>
            {currentScore != null && (
              <TouchableOpacity onPress={clearScore}>
                <Text style={styles.clearBtn}>Clear</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.scoreRow}>
            <TouchableOpacity style={styles.scoreBtn} onPress={() => changeScore(-1)}>
              <Text style={styles.scoreBtnText}>−</Text>
            </TouchableOpacity>

            <View style={styles.scoreDisplay}>
              {currentScore != null ? (
                <>
                  <Text style={styles.scoreNumber}>{currentScore}</Text>
                  <Text style={[styles.scoreDiff, { color: relColor(currentScore, currentPar, colors) }]}>
                    {relToPar(currentScore, currentPar)}
                  </Text>
                </>
              ) : (
                <TouchableOpacity onPress={() => changeScore(0)} style={styles.tapToEnter}>
                  <Text style={styles.tapToEnterText}>Tap + or − to enter score</Text>
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity style={styles.scoreBtn} onPress={() => changeScore(1)}>
              <Text style={styles.scoreBtnText}>+</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Scorecard button ───────────────────────────────────── */}
        <TouchableOpacity
          style={styles.scorecardBtn}
          onPress={() => navigation.navigate('GpsScorecard', {
            scores, holePars, holeCount, courseName, currentHole,
          })}
          activeOpacity={0.7}
        >
          <Text style={styles.scorecardBtnIcon}>📊</Text>
          <View>
            <Text style={styles.scorecardBtnLabel}>View Scorecard</Text>
            <Text style={styles.scorecardBtnSub}>
              {enteredHoles} of {holeCount} holes entered
            </Text>
          </View>
          <Text style={styles.scorecardBtnChevron}>›</Text>
        </TouchableOpacity>

        {/* ── Hole chip grid ─────────────────────────────────────── */}
        <View style={styles.chipGrid}>
          {Array.from({ length: holeCount }, (_, i) => i + 1).map((h) => {
            const s = scores[h];
            const p = holePars[h];
            const isActive = currentHole === h;
            const hasScore = s != null;
            const chipColor = hasScore
              ? (s < p ? colors.error : s === p ? colors.info : colors.backgroundTertiary)
              : isActive ? colors.primary : colors.cardBackground;
            return (
              <TouchableOpacity
                key={h}
                style={[styles.chip, { backgroundColor: chipColor, borderColor: isActive ? colors.primary : colors.borderLight }]}
                onPress={() => { setCurrentHole(h); setDistance(null); setBearing(null); }}
              >
                <Text style={[styles.chipText, (isActive || (hasScore && scores[h] <= holePars[h])) && { color: '#fff' }]}>
                  {h}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.backgroundSecondary },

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
  navBtn: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  navBtnDisabled: { opacity: 0.3 },
  navBtnText: { fontSize: Typography.md, fontWeight: '600', color: colors.primary },
  holeNavCenter: { alignItems: 'center' },
  holeNumLabel: { fontSize: Typography.xs, fontWeight: '700', color: colors.textSecondary, letterSpacing: 1 },
  holeNum: { fontSize: 40, fontWeight: '800', color: colors.textPrimary, lineHeight: 46 },
  parLabel: { fontSize: Typography.sm, color: colors.textSecondary },

  content: { padding: Spacing.md, gap: Spacing.md, paddingBottom: Spacing.xxxl },

  distanceCard: {
    backgroundColor: colors.cardBackground,
    borderRadius: BorderRadius.xl,
    paddingVertical: Spacing.xxxl,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    minHeight: 150,
    justifyContent: 'center',
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  centered: { alignItems: 'center', gap: Spacing.sm },
  loadingText: { fontSize: Typography.sm, color: colors.textSecondary },
  noDataIcon: { fontSize: 28, marginBottom: 4 },
  noDataText: { fontSize: Typography.md, fontWeight: '600', color: colors.textSecondary },
  noDataSub: { fontSize: Typography.sm, color: colors.textLight, textAlign: 'center' },
  distLabel: { fontSize: Typography.xs, fontWeight: '700', color: colors.textSecondary, letterSpacing: 1.5, marginBottom: Spacing.sm },
  distRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.xs },
  arrow: { fontSize: 44, fontWeight: '300', marginBottom: 6 },
  distNumber: { fontSize: 76, fontWeight: '800', lineHeight: 84 },
  distUnit: { fontSize: Typography.xl, color: colors.textSecondary, fontWeight: '600', marginBottom: 10 },
  mapBtn: { marginTop: Spacing.md, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.lg, borderRadius: 8, borderWidth: 1, borderColor: colors.primary },
  mapBtnText: { fontSize: Typography.sm, fontWeight: '600', color: colors.primary },
  edgeRow: { flexDirection: 'row', gap: Spacing.lg, marginTop: Spacing.sm },
  edgeText: { fontSize: Typography.md, fontWeight: '600', color: colors.textSecondary },
  bearingText: { fontSize: Typography.sm, color: colors.textSecondary, marginTop: Spacing.xs },

  gpsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    justifyContent: 'center',
    marginTop: -Spacing.xs,
  },
  gpsDot: { width: 7, height: 7, borderRadius: 4 },
  gpsText: { fontSize: Typography.sm, color: colors.textSecondary },

  scoreCard: {
    backgroundColor: colors.cardBackground,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  scoreCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  scoreCardTitle: { fontSize: Typography.sm, fontWeight: '700', color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5 },
  clearBtn: { fontSize: Typography.sm, color: colors.error },
  scoreRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  scoreBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.backgroundTertiary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  scoreBtnText: { fontSize: 28, fontWeight: '300', color: colors.textPrimary, lineHeight: 32 },
  scoreDisplay: { flex: 1, alignItems: 'center' },
  scoreNumber: { fontSize: 56, fontWeight: '800', color: colors.textPrimary, lineHeight: 60 },
  scoreDiff: { fontSize: Typography.md, fontWeight: '600', marginTop: 2 },
  tapToEnter: { paddingHorizontal: Spacing.md },
  tapToEnterText: { fontSize: Typography.sm, color: colors.textLight, textAlign: 'center' },

  scorecardBtn: {
    backgroundColor: colors.cardBackground,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  scorecardBtnIcon: { fontSize: 24 },
  scorecardBtnLabel: { fontSize: Typography.md, fontWeight: '600', color: colors.textPrimary },
  scorecardBtnSub: { fontSize: Typography.sm, color: colors.textSecondary, marginTop: 1 },
  scorecardBtnChevron: { marginLeft: 'auto', fontSize: 20, color: colors.textSecondary },

  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, justifyContent: 'center' },
  chip: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  chipText: { fontSize: Typography.sm, fontWeight: '600', color: colors.textPrimary },
});
