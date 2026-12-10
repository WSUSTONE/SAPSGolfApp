import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import * as Location from 'expo-location';
import { useTheme } from '../contexts/ThemeContext';
import { Colors, Spacing, Typography, BorderRadius } from '../styles/CommonStyles';
import { supabase } from '../config/supabase';
import { toListItems, mergeCourses } from '../utils/gpsCourses';

const OPENGOLF_BASE = 'https://api.opengolfapi.org/api/v1';

// Our courses with approved greens but no OpenGolfAPI listing (OpenGolfAPI is
// missing some, e.g. Pacific Dunes). Linked courses already come back from the API.
async function fetchOurGpsCourses() {
  const { data, error } = await supabase
    .from('courses')
    .select('id, name, city, state, latitude, longitude, course_greens!inner(hole_number)')
    .is('opengolf_course_id', null)
    .not('latitude', 'is', null)
    .eq('course_greens.status', 'approved');
  if (error) return [];
  return data || [];
}

export default function GpsRoundScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [locationGranted, setLocationGranted] = useState(null);
  const [userLocation, setUserLocation] = useState(null);
  const [nearbyError, setNearbyError] = useState(null);
  const ourCoursesRef = useRef(null);

  const ourCourses = useCallback(async () => {
    if (!ourCoursesRef.current) ourCoursesRef.current = await fetchOurGpsCourses();
    return ourCoursesRef.current;
  }, []);

  // Ask for location permission on mount and load nearby courses
  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      setLocationGranted(status === 'granted');
      if (status === 'granted') {
        loadNearbyCourses();
      }
    })();
  }, []);

  const loadNearbyCourses = useCallback(async () => {
    setNearbyLoading(true);
    setNearbyError(null);
    try {
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setUserLocation(loc.coords);
      const { latitude: lat, longitude: lng } = loc.coords;
      const url = `${OPENGOLF_BASE}/courses/search?lat=${lat}&lng=${lng}&limit=10`;
      const [data, ours] = await Promise.all([
        fetch(url).then((res) => res.json()).catch(() => ({ courses: [] })),
        ourCourses(),
      ]);
      const here = { lat, lng };
      setResults(mergeCourses(data.courses || [], toListItems(ours, here), { here }));
    } catch (err) {
      setNearbyError('Could not load nearby courses.');
    } finally {
      setNearbyLoading(false);
    }
  }, [ourCourses]);

  const searchCourses = useCallback(async (q) => {
    if (!q.trim()) {
      // If location available, reload nearby
      if (userLocation) {
        const { latitude: lat, longitude: lng } = userLocation;
        const [data, ours] = await Promise.all([
          fetch(`${OPENGOLF_BASE}/courses/search?lat=${lat}&lng=${lng}&limit=10`).then((res) => res.json()).catch(() => ({ courses: [] })),
          ourCourses(),
        ]);
        const here = { lat, lng };
        setResults(mergeCourses(data.courses || [], toListItems(ours, here), { here }));
      }
      return;
    }
    setLoading(true);
    try {
      const url = `${OPENGOLF_BASE}/courses/search?q=${encodeURIComponent(q)}${userLocation ? `&lat=${userLocation.latitude}&lng=${userLocation.longitude}` : ''}&limit=15`;
      const [data, ours] = await Promise.all([
        fetch(url).then((res) => res.json()).catch(() => ({ courses: [] })),
        ourCourses(),
      ]);
      const here = userLocation ? { lat: userLocation.latitude, lng: userLocation.longitude } : null;
      setResults(mergeCourses(data.courses || [], toListItems(ours, here), { query: q, here }));
    } catch {
      Alert.alert('Error', 'Failed to search courses.');
    } finally {
      setLoading(false);
    }
  }, [userLocation, ourCourses]);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => searchCourses(query), 350);
    return () => clearTimeout(t);
  }, [query, searchCourses]);

  const pickCourse = (course) => {
    navigation.navigate('GpsHole', {
      // Our own course (no OpenGolfAPI listing): the round runs on our data.
      courseId: course.saps_course_id ? null : course.id,
      sapsCourseId: course.saps_course_id || null,
      courseName: course.course_name,
      courseLocation: { lat: course.lat, lng: course.lng },
    });
  };

  const renderCourse = ({ item }) => {
    const dist = item.distance_mi != null ? `${item.distance_mi.toFixed(1)} mi` : null;
    return (
      <TouchableOpacity style={styles.card} onPress={() => pickCourse(item)} activeOpacity={0.7}>
        <View style={styles.cardMain}>
          <Text style={styles.courseName} numberOfLines={1}>{item.course_name}</Text>
          <Text style={styles.courseDetail}>{[item.city, item.state].filter(Boolean).join(', ')}</Text>
        </View>
        <View style={styles.cardRight}>
          {dist && <Text style={styles.distText}>{dist}</Text>}
          <Text style={styles.parText}>{[item.holes ? `${item.holes}H` : null, item.par ? `Par ${item.par}` : null].filter(Boolean).join(' · ')}</Text>
          <Text style={styles.chevron}>›</Text>
        </View>
      </TouchableOpacity>
    );
  };

  const listHeader = (
    <View style={styles.listHeader}>
      <Text style={styles.sectionLabel}>
        {query.trim() ? 'Search Results' : locationGranted ? 'Courses Near You' : 'Search for a Course'}
      </Text>
      {nearbyLoading && <ActivityIndicator size="small" color={colors.primary} />}
      {!nearbyLoading && locationGranted && !query.trim() && (
        <TouchableOpacity onPress={loadNearbyCourses}>
          <Text style={styles.refreshLink}>Refresh</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Search Bar */}
      <View style={styles.searchRow}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search course name..."
          placeholderTextColor={colors.textLight}
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
          autoCapitalize="words"
        />
        {loading && <ActivityIndicator size="small" color={colors.primary} style={{ marginLeft: Spacing.sm }} />}
      </View>

      {/* Location permission nudge */}
      {locationGranted === false && (
        <View style={styles.permissionBanner}>
          <Text style={styles.permissionText}>
            📍 Enable location to see nearby courses
          </Text>
        </View>
      )}

      {nearbyError && (
        <TouchableOpacity style={styles.errorBanner} onPress={loadNearbyCourses}>
          <Text style={styles.errorText}>{nearbyError} Tap to retry.</Text>
        </TouchableOpacity>
      )}

      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        renderItem={renderCourse}
        ListHeaderComponent={listHeader}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          !nearbyLoading && !loading ? (
            <Text style={styles.emptyText}>
              {query.trim() ? 'No courses found.' : 'No courses nearby.'}
            </Text>
          ) : null
        }
      />
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundSecondary,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardBackground,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderLight,
  },
  searchInput: {
    flex: 1,
    height: 40,
    backgroundColor: colors.backgroundTertiary,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    fontSize: Typography.md,
    color: colors.textPrimary,
  },
  permissionBanner: {
    backgroundColor: colors.warning + '22',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.warning + '44',
  },
  permissionText: {
    fontSize: Typography.sm,
    color: colors.warning,
    textAlign: 'center',
  },
  errorBanner: {
    backgroundColor: colors.error + '22',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  errorText: {
    fontSize: Typography.sm,
    color: colors.error,
    textAlign: 'center',
  },
  listContent: {
    paddingBottom: Spacing.xxxl,
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  sectionLabel: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  refreshLink: {
    fontSize: Typography.sm,
    color: colors.primary,
    fontWeight: '600',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardBackground,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderLight,
  },
  cardMain: {
    flex: 1,
  },
  courseName: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  courseDetail: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
  },
  cardRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  distText: {
    fontSize: Typography.sm,
    fontWeight: '700',
    color: colors.primary,
  },
  parText: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
  },
  chevron: {
    fontSize: 20,
    color: colors.textSecondary,
    marginTop: 2,
  },
  emptyText: {
    textAlign: 'center',
    color: colors.textSecondary,
    fontSize: Typography.md,
    paddingTop: Spacing.xxxl,
  },
});
