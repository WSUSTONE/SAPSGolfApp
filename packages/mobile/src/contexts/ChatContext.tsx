import React, { createContext, useContext, useState } from 'react';
import ChatAssistantModal from '../components/chat/ChatAssistantModal';
import { useAuth } from './AuthContext';

interface ChatContextValue {
  openChat: () => void;
}

const ChatContext = createContext<ChatContextValue>({ openChat: () => {} });

export const useChatContext = () => useContext(ChatContext);

export const ChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [visible, setVisible] = useState(false);
  const { isAdmin, adminModeEnabled } = useAuth() as any;
  const persona = isAdmin && adminModeEnabled ? 'admin' : 'mobile_golfer';

  return (
    <ChatContext.Provider value={{ openChat: () => setVisible(true) }}>
      {children}
      <ChatAssistantModal
        visible={visible}
        persona={persona}
        onDismiss={() => setVisible(false)}
      />
    </ChatContext.Provider>
  );
};
