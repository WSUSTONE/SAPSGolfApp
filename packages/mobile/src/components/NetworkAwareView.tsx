import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Banner, useTheme } from 'react-native-paper';
import NetInfo, { useNetInfo } from '@react-native-community/netinfo';

interface NetworkAwareViewProps {
  children: React.ReactNode;
  onOffline?: () => void;
  onOnline?: () => void;
}

/**
 * A component that wraps content and shows a banner when offline
 * Used for consistent network status feedback across the app
 */
export default function NetworkAwareView({ 
  children, 
  onOffline, 
  onOnline 
}: NetworkAwareViewProps) {
  const netInfo = useNetInfo();
  const theme = useTheme();
  const [showBanner, setShowBanner] = useState(false);
  
  // Monitor network status changes
  useEffect(() => {
    if (netInfo.isConnected === false) {
      setShowBanner(true);
      onOffline?.();
    } else if (netInfo.isConnected === true) {
      setShowBanner(false);
      onOnline?.();
    }
  }, [netInfo.isConnected, onOffline, onOnline]);
  
  return (
    <View style={styles.container}>
      <Banner
        visible={showBanner}
        icon="wifi-off"
        actions={[
          {
            label: 'Check Connection',
            onPress: () => NetInfo.fetch(),
          },
        ]}
        style={{
          backgroundColor: theme.colors.errorContainer,
        }}
      >
        You are offline. Some features may be limited.
      </Banner>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
