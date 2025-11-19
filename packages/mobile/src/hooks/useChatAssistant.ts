import { useCallback, useMemo } from 'react';
import { Platform } from 'react-native';
import type { ChatbotPersonaId } from '../chatbot/personaConfig';

const DEFAULT_ENDPOINT = Platform.select({
  android: 'http://10.0.2.2:8888/.netlify/functions/chatbot-proxy',
  default: 'http://localhost:8888/.netlify/functions/chatbot-proxy',
});

export interface ChatAssistantResponse {
  reply: string;
  actions?: { label: string; path: string }[];
  persona?: ChatbotPersonaId;
  sources?: string[];
}

export const useChatAssistant = () => {
  const endpoint = useMemo(() => {
    return process.env.EXPO_PUBLIC_CHATBOT_URL || DEFAULT_ENDPOINT;
  }, []);

  const sendMessage = useCallback(
    async (message: string, persona: ChatbotPersonaId): Promise<ChatAssistantResponse> => {
      let response: Response;

      try {
        response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ message, persona }),
        });
      } catch (error) {
        throw new Error(`Unable to reach chatbot service at ${endpoint}. ${String(error)}`);
      }

      if (!response.ok) {
        const errorText = await response.text().catch(() => undefined);
        throw new Error(errorText || 'Failed to get response.');
      }

      const data = await response.json();
      return {
        reply: data.reply,
        actions: data.actions,
        persona: data.persona,
        sources: data.sources,
      };
    },
    [endpoint]
  );

  return { endpoint, sendMessage };
};
