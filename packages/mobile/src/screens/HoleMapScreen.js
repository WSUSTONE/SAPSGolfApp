import React, { useEffect, useMemo, useState } from 'react';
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

export default function HoleMapScreen({ route }) {
  const { courseId, holeNumber } = route.params;
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [green, setGreen] = useState(null);
  const [gps, setGps] = useState(null);
  const [status, setStatus] = useState('loading');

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

      const { status: permission } = await Location.requestForegroundPermissionsAsync();
      if (permission !== 'granted' || cancelled) return;
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      if (!cancelled) setGps(loc.coords);
    })();
    return () => { cancelled = true; };
  }, [courseId, holeNumber]);

  const html = useMemo(() => {
    if (!green) return null;
    return buildHoleMapHtml({
      outline: green.outline,
      center: green.center,
      tee: green.tee,
      gps: gps ? { latitude: gps.latitude, longitude: gps.longitude } : null,
      holeNumber,
      imageryKey: process.env.EXPO_PUBLIC_ARCGIS_API_KEY,
    });
  }, [green, gps, holeNumber]);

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
