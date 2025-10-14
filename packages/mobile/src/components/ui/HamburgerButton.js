import React, { useState, useEffect } from 'react';
import { TouchableOpacity, Text, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useNavigationState } from '@react-navigation/native';
import { useMenu } from '../../contexts/MenuContext';
import { Colors, Spacing } from '../../styles/CommonStyles';
import { AdminModeToggle } from '../common/AdminModeToggle';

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
  
  console.log('🍔 Rendering hamburger button with admin toggle!');

  return (
    <View style={[styles.container, { top: insets.top + 8 }]}>
      {/* Hamburger Menu Button */}
      <TouchableOpacity
        onPress={toggleMenu}
        style={styles.button}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        accessibilityLabel="Open menu"
        accessibilityRole="button"
      >
        <Text style={styles.text}>☰</Text>
      </TouchableOpacity>
      
      {/* Admin Mode Toggle - Right side */}
      <View style={styles.adminToggleContainer}>
        <AdminModeToggle size="sm" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 12,
    zIndex: 9999,
    elevation: 10,
  },
  button: {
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
    fontWeight: 'bold',
  },
  adminToggleContainer: {
    // Container for admin toggle on the right side
  },
});
