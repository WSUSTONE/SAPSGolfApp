import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import WebView from 'react-native-webview';
import * as Location from 'expo-location';
import { supabase } from '../config/supabase';
import { useTheme } from '../contexts/ThemeContext';
import { Spacing, Typography } from '../styles/CommonStyles';
import { buildHoleMapHtml } from '../components/golf/holeMapHtml';

const DEBUG_BRIDGE = `
  window.onerror = function (msg, src, line) {
    window.ReactNativeWebView.postMessage('js error: ' + msg + ' line ' + line);
  };
  true;
`;

const GPS_INTERVAL_MS = 3000;

export default function HoleMapScreen({ route }) {
  const { courseId, holeNumber } = route.params;
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [green, setGreen] = useState(null);
  const [gps, setGps] = useState(null);
  const [status, setStatus] = useState('loading');
  const webRef = useRef(null);
  const pageLoaded = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from('course_greens')
        .select('green_lat, green_lng, green_outline, tee_lat, tee_lng')
        .eq('course_id', courseId)
        .eq('hole_number', holeNumber)
        .eq('status', 'approved')
        .maybeSingle();
      if (cancelled) return;
      if (error || !data) {
        setStatus('no-green');
        return;
      }
      setGreen({
        center: { lat: data.green_lat, lng: data.green_lng },
        outline: data.green_outline,
        tee: data.tee_lat != null && data.tee_lng != null ? { lat: data.tee_lat, lng: data.tee_lng } : null,
      });
      setStatus('ready');
    })();
    return () => { cancelled = true; };
  }, [courseId, holeNumber]);

  // Follow the player for as long as the map is open.
  useEffect(() => {
    let subscription = null;
    let cancelled = false;
    (async () => {
      const { status: permission } = await Location.requestForegroundPermissionsAsync();
      if (permission !== 'granted' || cancelled) return;
      const sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.BestForNavigation, timeInterval: GPS_INTERVAL_MS, distanceInterval: 1 },
        (loc) => { if (!cancelled) setGps(loc.coords); }
      );
      if (cancelled) sub.remove(); else subscription = sub;
    })();
    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, []);

  // The page is built once per hole; later fixes are pushed into it so the
  // map keeps its zoom and any tapped point.
  const html = useMemo(() => {
    if (!green) return null;
    pageLoaded.current = false;
    return buildHoleMapHtml({
      outline: green.outline,
      center: green.center,
      tee: green.tee,
      gps: null,
      holeNumber,
      imageryKey: process.env.EXPO_PUBLIC_ARCGIS_API_KEY,
    });
  }, [green, holeNumber]);

  const pushPosition = (coords) => {
    if (!coords || !pageLoaded.current || !webRef.current) return;
    webRef.current.injectJavaScript(
      `window.setMe && window.setMe(${Number(coords.latitude)}, ${Number(coords.longitude)}); true;`
    );
  };

  useEffect(() => { pushPosition(gps); }, [gps]);

  if (status === 'loading') {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (status === 'no-green' || !html) {
    return (
      <View style={styles.centered}>
        <Text style={styles.message}>No approved green for hole {holeNumber}.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <WebView
        ref={webRef}
        onLoadEnd={() => { pageLoaded.current = true; pushPosition(gps); }}
        originWhitelist={['*']}
        source={{ html }}
        style={styles.webview}
        scrollEnabled={false}
        injectedJavaScriptBeforeContentLoaded={DEBUG_BRIDGE}
        onMessage={(e) => console.log('HOLEMAP', e.nativeEvent.data)}
        onError={(e) => console.log('HOLEMAP webview error', e.nativeEvent.description)}
        startInLoadingState
        renderLoading={() => (
          <View style={styles.centered}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        )}
      />
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.backgroundSecondary },
  webview: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.lg },
  message: { fontSize: Typography.md, color: colors.textSecondary, textAlign: 'center' },
});
