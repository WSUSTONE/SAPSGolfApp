import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../../styles/CommonStyles';

interface ChatFabProps {
  onPress: () => void;
}

export const ChatFab: React.FC<ChatFabProps> = ({ onPress }) => {
  const insets = useSafeAreaInsets();
  
  return (
    <TouchableOpacity
      style={[styles.fab, { bottom: 32 + insets.bottom }]}
      onPress={onPress}
      accessibilityLabel="Open SAPS chat assistant"
      activeOpacity={0.8}
    >
      <Ionicons name="chatbubble-ellipses" size={24} color="#fff" />
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.27,
    shadowRadius: 4.65,
  },
});

export default ChatFab;
