import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../contexts/ThemeContext';

const MessageBanner = ({
  message,
  severity = 'info', // 'error', 'warning', 'info', 'success'
  storageKey = null, // Key to persist dismissal
  autoHideDuration = null, // Auto-hide after X milliseconds (optional)
  onClose = null, // Callback when banner is closed
}) => {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const [visible, setVisible] = useState(true);
  const [fadeAnim] = useState(new Animated.Value(1));

  useEffect(() => {
    checkDismissalStatus();
  }, [storageKey]);

  useEffect(() => {
    // Auto-hide after duration if specified
    if (autoHideDuration && visible) {
      const timer = setTimeout(() => {
        handleClose();
      }, autoHideDuration);
      return () => clearTimeout(timer);
    }
  }, [autoHideDuration, visible]);

  const checkDismissalStatus = async () => {
    if (storageKey) {
      try {
        const dismissed = await AsyncStorage.getItem(`banner-dismissed-${storageKey}`);
        if (dismissed === 'true') {
          setVisible(false);
        }
      } catch (error) {
        console.error('Error checking banner dismissal status:', error);
      }
    }
  };

  const handleClose = async () => {
    // Fade out animation
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 300,
      useNativeDriver: true,
    }).start(() => {
      setVisible(false);
      if (onClose) {
        onClose();
      }
    });

    // Persist dismissal if storageKey is provided
    if (storageKey) {
      try {
        await AsyncStorage.setItem(`banner-dismissed-${storageKey}`, 'true');
      } catch (error) {
        console.error('Error saving banner dismissal:', error);
      }
    }
  };

  if (!visible) {
    return null;
  }

  const getColors = () => {
    switch (severity) {
      case 'error':
        return { bg: colors.error + '22', text: colors.error };
      case 'warning':
        return { bg: colors.warning + '22', text: colors.warning };
      case 'success':
        return { bg: colors.success + '22', text: colors.success };
      case 'info':
      default:
        return { bg: colors.info + '22', text: colors.info };
    }
  };

  const getIcon = () => {
    switch (severity) {
      case 'error':   return '❌';
      case 'warning': return '⚠️';
      case 'success': return '✅';
      case 'info':
      default:        return 'ℹ️';
    }
  };

  const { bg, text } = getColors();

  return (
    <Animated.View
      style={[
        styles.container,
        {
          backgroundColor: bg,
          opacity: fadeAnim,
          paddingTop: insets.top + 12,
          borderBottomColor: text + '33',
        },
      ]}
    >
      <View style={styles.content}>
        <Text style={styles.icon}>{getIcon()}</Text>
        <Text style={[styles.message, { color: text }]}>
          {message}
        </Text>
        <TouchableOpacity
          onPress={handleClose}
          style={styles.closeButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={[styles.closeIcon, { color: text }]}>✕</Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  icon: {
    fontSize: 18,
    marginRight: 12,
  },
  message: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  closeButton: {
    marginLeft: 12,
    padding: 4,
  },
  closeIcon: {
    fontSize: 20,
    fontWeight: 'bold',
  },
});

export default MessageBanner;
