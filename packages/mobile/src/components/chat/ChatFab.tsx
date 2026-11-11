import React, { useMemo } from 'react';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../contexts/ThemeContext';

interface ChatFabProps {
  onPress: () => void;
}

export const ChatFab: React.FC<ChatFabProps> = ({ onPress }) => {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const fabStyle = useMemo(() => ({
    position: 'absolute' as const,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.27,
    shadowRadius: 4.65,
  }), [colors.primary]);

  return (
    <TouchableOpacity
      style={[fabStyle, { bottom: 32 + insets.bottom }]}
      onPress={onPress}
      accessibilityLabel="Open SAPS chat assistant"
      activeOpacity={0.8}
    >
      <Ionicons name="chatbubble-ellipses" size={24} color={colors.textOnPrimary} />
    </TouchableOpacity>
  );
};

export default ChatFab;
