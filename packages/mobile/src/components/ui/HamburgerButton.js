import React from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMenu } from '../../contexts/MenuContext';
import { Colors, Spacing } from '../../styles/CommonStyles';

export default function HamburgerButton() {
  const insets = useSafeAreaInsets();
  const { toggleMenu } = useMenu();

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
    zIndex: 2000,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    color: Colors.white,
    fontSize: 20,
    fontWeight: '700',
  },
});
