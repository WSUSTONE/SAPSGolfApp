import React from 'react';
import { StyleSheet } from 'react-native';
import { FAB } from 'react-native-paper';
import { Colors } from '../../styles/CommonStyles';

interface ChatFabProps {
  onPress: () => void;
}

export const ChatFab: React.FC<ChatFabProps> = ({ onPress }) => {
  return (
    <FAB
      icon="chat"
      style={styles.fab}
      color="#fff"
      onPress={onPress}
      accessibilityLabel="Open SAPS chat assistant"
    />
  );
};

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 32,
    backgroundColor: Colors.primary,
  },
});

export default ChatFab;
