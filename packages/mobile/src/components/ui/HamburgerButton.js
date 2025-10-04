import React, { useState, useEffect } from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useNavigationState } from '@react-navigation/native';
import { useMenu } from '../../contexts/MenuContext';
import { Colors, Spacing } from '../../styles/CommonStyles';

export default function HamburgerButton() {
  const insets = useSafeAreaInsets();
  const { toggleMenu } = useMenu();
  const navigation = useNavigation();
  
  // Use useNavigationState hook instead of getState()
  const currentRouteName = useNavigationState(state => {
    if (!state || !state.routes || state.routes.length === 0) {
      return null;
    }
    return state.routes[state.index]?.name;
  });
  
  console.log('🍔 HamburgerButton - Current route:', currentRouteName);
  
  // Only show on Dashboard
  if (currentRouteName !== 'Dashboard') {
    return null;
  }
  
  console.log('🍔 Rendering hamburger button!');

  return (
    <TouchableOpacity
      onPress={toggleMenu}
      style={[styles.button, { top: insets.top + 8 }]}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      accessibilityLabel="Open menu"
      accessibilityRole="button"
    >
      <Text style={styles.text}>☰</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    left: 12,
    zIndex: 9999, // Higher z-index for Android
    elevation: 10, // Android-specific elevation
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.3)', // Slightly more visible
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    color: Colors.white,
    fontSize: 20,
    fontWeight: '700',
  },
});
