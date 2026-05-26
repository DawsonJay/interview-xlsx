export const APP_ROUTES = {
  HOME: "/",
} as const;

export const API_ROUTES = {
  CHAT: "/api/chat",
  UPLOAD: "/api/upload",
  FILES: "/api/files",
  CHATS: "/api/chats",
} as const;

export const buildChatRoute = (chatId: string): string => `/chat/${chatId}`;
