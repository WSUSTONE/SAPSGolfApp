export interface ChatbotAction {
  label: string;
  description?: string;
  path: string;
}

export interface ChatbotPersonaConfig {
  id: string;
  displayName: string;
  description: string;
  welcomeMessage: string;
  systemPrompt: string;
  navigationActions: ChatbotAction[];
  docPaths: string[];
}
