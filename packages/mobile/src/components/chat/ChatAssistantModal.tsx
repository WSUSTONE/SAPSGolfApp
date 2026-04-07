import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { personaConfig, defaultPersonaId, ChatbotPersonaId } from '../../chatbot/personaConfig';
import { useChatAssistant } from '../../hooks/useChatAssistant';
import { Colors } from '../../styles/CommonStyles';
import { useTheme } from '../../contexts/ThemeContext';
import { navigationRef } from '../../navigation/navigationRef';

interface ChatAssistantModalProps {
  visible: boolean;
  persona?: ChatbotPersonaId;
  onDismiss: () => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  actions?: { label: string; path: string }[];
}

const routeMap: Record<string, string> = {
  '/': 'Dashboard',
  '/leaderboard': 'Leaderboard',
  '/teams': 'TeamsBrowser',
  '/matches': 'Dashboard',
  '/my-profile': 'PlayerProfile',
  '/admin': 'Dashboard',
  '/admin/test-data': 'Dashboard',
};

export const ChatAssistantModal: React.FC<ChatAssistantModalProps> = ({
  visible,
  persona = 'mobile_golfer',
  onDismiss,
}) => {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { sendMessage } = useChatAssistant();

  const personaDefinition = useMemo(
    () => personaConfig[persona] || personaConfig[defaultPersonaId],
    [persona]
  );

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: personaDefinition.welcomeMessage,
      actions: personaDefinition.navigationActions,
    },
  ]);

  useEffect(() => {
    if (visible) {
      setMessages([
        {
          id: 'welcome',
          role: 'assistant',
          content: personaDefinition.welcomeMessage,
          actions: personaDefinition.navigationActions,
        },
      ]);
      setInput('');
      setError(null);
    }
  }, [visible, personaDefinition]);

  const scrollToEnd = () => {
    requestAnimationFrame(() => {
      listRef.current?.scrollToEnd({ animated: true });
    });
  };

  const handleSend = async () => {
    if (!input.trim() || isSending) {
      return;
    }

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: input.trim(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsSending(true);
    setError(null);

    try {
      const response = await sendMessage(userMessage.content, persona);
      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: response.reply || 'Sorry, I had trouble responding to that.',
        actions: response.actions,
      };
      setMessages((prev) => [...prev, assistantMessage]);
      scrollToEnd();
    } catch (err: any) {
      console.error('Chat assistant error', err);
      setError(err.message || 'Failed to reach the assistant.');
    } finally {
      setIsSending(false);
    }
  };

  const handleAction = (label: string, path: string) => {
    const targetRoute = routeMap[path];
    if (targetRoute) {
      navigationRef.current?.navigate(targetRoute as never);
    }
    onDismiss();
  };

  const renderItem = ({ item }: { item: ChatMessage }) => {
    const isUser = item.role === 'user';
    return (
      <View
        style={[
          styles.messageContainer,
          isUser ? styles.userContainer : styles.assistantContainer,
        ]}
      >
        <View
          style={[
            styles.messageBubble,
            isUser ? styles.userBubble : styles.assistantBubble,
          ]}
        >
          <Text style={isUser ? styles.userText : styles.assistantText}>{item.content}</Text>
        </View>
        {item.actions && item.actions.length > 0 && (
          <View style={styles.actionsRow}>
            {item.actions.map((action, idx) => (
              <TouchableOpacity
                key={`${action.label}-${idx}`}
                style={styles.actionChip}
                onPress={() => handleAction(action.label, action.path)}
              >
                <Text style={styles.actionText}>{action.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    );
  };

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
    if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 40) {
      // near bottom
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onDismiss}>
      <KeyboardAvoidingView
        style={styles.modalContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
          <Text style={styles.title}>{personaDefinition.displayName} Assistant</Text>
          <TouchableOpacity style={styles.closeButton} onPress={onDismiss}>
            <Text style={styles.closeText}>Close</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.listContainer}>
          <FlatList
            ref={listRef}
            data={messages}
            renderItem={renderItem}
            keyExtractor={(item) => item.id}
            onContentSizeChange={scrollToEnd}
            onLayout={scrollToEnd}
            onScroll={handleScroll}
            contentContainerStyle={styles.listContent}
          />
        </View>
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            placeholder="Ask a question..."
            value={input}
            onChangeText={setInput}
            editable={!isSending}
            multiline
            numberOfLines={3}
          />
          <TouchableOpacity
            style={[styles.sendButton, isSending || !input.trim() ? styles.sendButtonDisabled : null]}
            onPress={handleSend}
            disabled={isSending || !input.trim()}
          >
            <Text style={styles.sendButtonText}>{isSending ? '...' : 'Send'}</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const makeStyles = (colors: any) => StyleSheet.create({
  modalContainer: {
    flex: 1,
    backgroundColor: colors.backgroundSecondary,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.cardBackground,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    color: Colors.primary,
  },
  closeButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  closeText: {
    color: Colors.primary,
    fontWeight: '600',
  },
  listContainer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  listContent: {
    paddingBottom: 24,
    gap: 12,
  },
  messageContainer: {
    maxWidth: '90%',
  },
  userContainer: {
    alignSelf: 'flex-end',
  },
  assistantContainer: {
    alignSelf: 'flex-start',
  },
  messageBubble: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
  },
  userBubble: {
    backgroundColor: Colors.primary,
  },
  assistantBubble: {
    backgroundColor: colors.cardBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  userText: {
    color: '#fff',
    fontSize: 15,
  },
  assistantText: {
    color: colors.textPrimary,
    fontSize: 15,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  actionChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#e5f6ff',
    borderWidth: 1,
    borderColor: '#38bdf8',
  },
  actionText: {
    color: '#0ea5e9',
    fontWeight: '600',
  },
  errorText: {
    color: '#ef4444',
    textAlign: 'center',
    marginBottom: 8,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.cardBackground,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 100,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.textPrimary,
    marginRight: 12,
  },
  sendButton: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: Colors.primary,
  },
  sendButtonDisabled: {
    backgroundColor: '#9ca3af',
  },
  sendButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 15,
  },
});

export default ChatAssistantModal;
