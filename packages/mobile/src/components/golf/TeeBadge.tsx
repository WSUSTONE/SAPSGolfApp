import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

interface TeeBadgeProps {
  teeName: string | null | undefined;
  size?: 'small' | 'medium';
}

/**
 * Tee badge component - shows abbreviated tee name with color
 * B = Blue, LB = Light Blue, G = Grey, W = White, R = Red, etc.
 */
const TeeBadge: React.FC<TeeBadgeProps> = ({ teeName, size = 'small' }) => {
  if (!teeName) return null;

  // Get abbreviated code
  const getCode = (name: string): string => {
    const lower = name.toLowerCase();
    if (lower.includes('light blue')) return 'LB';
    if (lower.includes('burgundy')) return 'Bu';
    if (lower.includes('blue')) return 'B';
    if (lower.includes('grey') || lower.includes('gray')) return 'G';
    if (lower.includes('white')) return 'W';
    if (lower.includes('red')) return 'R';
    if (lower.includes('gold')) return 'Gd';
    if (lower.includes('black')) return 'Bk';
    if (lower.includes('green')) return 'Gr';
    return name.substring(0, 2).toUpperCase();
  };

  // Get color from tee name
  const getColor = (name: string): string => {
    const lower = name.toLowerCase();
    if (lower.includes('light blue')) return '#60a5fa'; // Light blue
    if (lower.includes('burgundy')) return '#7f1d1d'; // Burgundy (dark red)
    if (lower.includes('blue')) return '#1e40af'; // Dark blue
    if (lower.includes('grey') || lower.includes('gray')) return '#6b7280'; // Grey
    if (lower.includes('white')) return '#e5e7eb'; // White-ish
    if (lower.includes('red')) return '#dc2626'; // Red
    if (lower.includes('gold')) return '#d97706'; // Gold
    if (lower.includes('black')) return '#111827'; // Black
    if (lower.includes('green')) return '#166534'; // Green
    return '#4b5563'; // Default gray
  };

  const code = getCode(teeName);
  const color = getColor(teeName);
  const isLightBg = color.includes('e5e7eb') || color.includes('f3f4f6') || color.includes('white');

  const dimensions = size === 'medium' 
    ? { width: 28, height: 28, fontSize: 11 } 
    : { width: 22, height: 22, fontSize: 9 };

  return (
    <View
      style={[
        styles.badge,
        {
          width: dimensions.width,
          height: dimensions.height,
          backgroundColor: color,
          borderColor: color,
        },
      ]}
    >
      <Text style={[styles.text, { fontSize: dimensions.fontSize, color: isLightBg ? '#374151' : '#ffffff' }]}>
        {code}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    borderRadius: 4,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  text: {
    fontWeight: '700',
  },
});

export { TeeBadge };
export default TeeBadge;
