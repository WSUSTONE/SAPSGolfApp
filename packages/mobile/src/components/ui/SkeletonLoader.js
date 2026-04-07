import React, { useEffect, useRef } from 'react';
import { View, Animated } from 'react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { Colors, BorderRadius, Spacing } from '../../styles/CommonStyles';

const SkeletonLoader = ({
  width = '100%',
  height = 20,
  borderRadius = BorderRadius.sm,
  style = {}
}) => {
  const animatedValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(animatedValue, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: false,
        }),
        Animated.timing(animatedValue, {
          toValue: 0,
          duration: 1000,
          useNativeDriver: false,
        }),
      ])
    );

    animation.start();

    return () => animation.stop();
  }, [animatedValue]);

  const backgroundColor = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [Colors.gray200, Colors.gray300],
  });

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor,
        },
        style,
      ]}
    />
  );
};

// Skeleton Card Component
export const SkeletonCard = ({ style = {} }) => {
  const { colors } = useTheme();

  return (
    <View style={[
      {
        backgroundColor: colors.cardBackground,
        padding: Spacing.cardPadding,
        borderRadius: BorderRadius.card,
        marginBottom: Spacing.lg,
        borderWidth: 1,
        borderColor: colors.borderLight,
      },
      style
    ]}>
      <SkeletonLoader width="60%" height={20} style={{ marginBottom: Spacing.sm }} />
      <SkeletonLoader width="40%" height={16} style={{ marginBottom: Spacing.md }} />
      <SkeletonLoader width="100%" height={14} style={{ marginBottom: Spacing.xs }} />
      <SkeletonLoader width="80%" height={14} />
    </View>
  );
};

// Skeleton List Component
export const SkeletonList = ({ count = 3 }) => (
  <View>
    {Array.from({ length: count }).map((_, index) => (
      <SkeletonCard key={index} />
    ))}
  </View>
);

export default SkeletonLoader;
