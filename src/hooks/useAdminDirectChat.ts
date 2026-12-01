import { useCallback, useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { BASE_URL } from "../config/env.config";
import useUserStore from "../store/user/user";
import type { ChatMessage } from "../types/chat/chat";
import {
  adminDeleteDirectConversation,
  adminDeleteDirectMessage,
  getAdminDirectConversations,
  getAdminDirectMessages,
  getAdminOfficialConversations,
  getOrCreateDirectConversation,
  getOrCreateOfficialConversation,
  sendDirectMessage,
  type DirectConversationListItem,
  type DirectMessagePayload,
} from "../features/chat/direct.api";

export type DirectInboxMode = "team" | "all";

function normalizeMessage(raw: DirectMessagePayload | Record<string, unknown>): ChatMessage {
  const anyRaw = raw as Record<string, unknown>;
  const senderRaw = (anyRaw.user_id ?? anyRaw.sender_id ?? {}) as Record<string, unknown>;
  const sender =
    senderRaw && typeof senderRaw === "object"
      ? senderRaw
      : { _id: String(senderRaw ?? "") };

  return {
    _id: String(anyRaw._id ?? ""),
    room_id: String(anyRaw.conversation_id ?? ""),
    user_id: {
      _id: String((sender._id as { toString?: () => string })?.toString?.() ?? sender._id ?? ""),
      nickname: String(sender.nickname ?? "User"),
      avatar_url: typeof sender.avatar_url === "string" ? sender.avatar_url : undefined,
      currentLevel: typeof sender.currentLevel === "number" ? sender.currentLevel : 0,
      psychotype: sender.psychotype as ChatMessage["user_id"]["psychotype"],
    },
    content: String(anyRaw.content ?? ""),
    message_type: (anyRaw.message_type as ChatMessage["message_type"]) || "text",
    moderation_status: "approved",
    created_at: String(anyRaw.created_at ?? new Date().toISOString()),
    updated_at: String(anyRaw.updated_at ?? anyRaw.created_at ?? new Date().toISOString()),
    attachment: anyRaw.attachment as ChatMessage["attachment"],
  };
}

function enrichConversations(
  list: DirectConversationListItem[],
  currentUserId: string | undefined,
): DirectConversationListItem[] {
  return list.map((conv) => {
    if (conv.other_user) return conv;
    const participants = conv.participants ?? [];
    const other =
      participants.find((p) => p._id !== currentUserId) ?? participants[0];
    return { ...conv, other_user: other };
  });
}

export function useAdminDirectChat() {
  const user = useUserStore((s) => s.user);
  const token = useUserStore((s) => s.token);
  const userId = user?._id;

  const [inboxMode, setInboxMode] = useState<DirectInboxMode>("team");
  const [conversations, setConversations] = useState<DirectConversationListItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [activeTitle, setActiveTitle] = useState<string>("");
  const [activeKind, setActiveKind] = useState<"peer" | "official" | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const activeIdRef = useRef<string | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const inboxModeRef = useRef<DirectInboxMode>("team");
  const refreshConversationsRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    inboxModeRef.current = inboxMode;
  }, [inboxMode]);

  const refreshConversations = useCallback(async () => {
    setLoadingList(true);
    try {
      const res =
        inboxModeRef.current === "team"
          ? await getAdminOfficialConversations()
          : await getAdminDirectConversations();
      const list = Array.isArray(res.data) ? res.data : [];
      setConversations(enrichConversations(list, userId));
    } catch (e) {
      console.error(e);
      setError("Failed to load direct conversations");
    } finally {
      setLoadingList(false);
    }
  }, [userId]);

  useEffect(() => {
    activeIdRef.current = activeConversationId;
  }, [activeConversationId]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    refreshConversationsRef.current = refreshConversations;
  }, [refreshConversations]);

  useEffect(() => {
    void refreshConversations();
  }, [refreshConversations, inboxMode]);

  // Socket for live DM updates (joined to user room via auth).
  useEffect(() => {
    if (!token || !userId) return;

    const socket = io(BASE_URL || "http://localhost:8000", {
      auth: { token },
      transports: ["websocket", "polling"],
      autoConnect: true,
      reconnection: true,
    });
    socketRef.current = socket;

    socket.on("connect", () => setIsConnected(true));
    socket.on("disconnect", () => setIsConnected(false));
    socket.on("direct_new_message", (payload: Record<string, unknown>) => {
      const convId = String(payload.conversation_id ?? "");
      if (!convId) return;
      void refreshConversationsRef.current();
      if (convId !== activeIdRef.current) return;
      const msg = normalizeMessage(payload);
      setMessages((prev) => {
        if (prev.some((m) => m._id === msg._id)) return prev;
        // Socket echo often arrives before HTTP replaces the optimistic bubble.
        const withoutOptimisticDup = prev.filter(
          (m) =>
            !(
              m.isOptimistic &&
              m.content === msg.content &&
              m.user_id?._id === msg.user_id?._id
            ),
        );
        return [...withoutOptimisticDup, msg];
      });
    });
    socket.on("direct_conversation_updated", () => {
      void refreshConversationsRef.current();
    });

    setIsConnected(socket.connected);

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, userId]);

  const openConversation = useCallback(
    async (
      conversationId: string,
      title?: string,
      kind?: "peer" | "official",
    ) => {
      setActiveConversationId(conversationId);
      setActiveTitle(title || "Conversation");
      setActiveKind(kind ?? (inboxModeRef.current === "team" ? "official" : null));
      setLoadingMessages(true);
      setError(null);
      try {
        const res = await getAdminDirectMessages(conversationId, { limit: 40 });
        // API returns newest-first; MessageList expects oldest→newest
        const chronological = [...res.data].reverse().map(normalizeMessage);
        setMessages(chronological);
        setHasMoreOlder(Boolean(res.hasMore));
      } catch (e) {
        console.error(e);
        setError("Failed to load messages");
        setMessages([]);
      } finally {
        setLoadingMessages(false);
      }
    },
    [],
  );

  const openChatWithUser = useCallback(
    async (targetUserId: string, nickname?: string) => {
      setError(null);
      try {
        const res = await getOrCreateDirectConversation(targetUserId);
        const conv = res.data;
        const title =
          nickname ||
          conv.participants?.find((p) => p._id !== userId)?.nickname ||
          "User";
        setInboxMode("all");
        inboxModeRef.current = "all";
        await refreshConversations();
        await openConversation(conv._id, title, "peer");
        return conv._id;
      } catch (e) {
        console.error(e);
        setError("Could not open chat with this user");
        throw e;
      }
    },
    [userId, refreshConversations, openConversation],
  );

  /** Open the shared GzaMe Team support thread for an end-user. */
  const openOfficialChatWithUser = useCallback(
    async (targetUserId: string, nickname?: string) => {
      setError(null);
      try {
        setInboxMode("team");
        inboxModeRef.current = "team";
        const res = await getOrCreateOfficialConversation(targetUserId);
        const conv = res.data;
        const title = nickname
          ? `Team · ${nickname}`
          : conv.other_user?.nickname
            ? `Team · ${conv.other_user.nickname}`
            : "GzaMe Team";
        await refreshConversations();
        await openConversation(conv._id, title, "official");
        return conv._id;
      } catch (e) {
        console.error(e);
        setError("Could not open Team chat with this user");
        throw e;
      }
    },
    [refreshConversations, openConversation],
  );

  const loadOlderMessages = useCallback(async () => {
    const convId = activeIdRef.current;
    const firstId = messagesRef.current[0]?._id;
    if (!convId || !firstId || loadingOlder || !hasMoreOlder) return;
    setLoadingOlder(true);
    try {
      const res = await getAdminDirectMessages(convId, {
        limit: 30,
        before: firstId,
      });
      const older = [...res.data].reverse().map(normalizeMessage);
      if (older.length) {
        setMessages((prev) => [...older, ...prev]);
      }
      setHasMoreOlder(Boolean(res.hasMore));
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingOlder(false);
    }
  }, [loadingOlder, hasMoreOlder]);

  const send = useCallback(
    async (content: string) => {
      const convId = activeIdRef.current;
      if (!convId || !content.trim() || !user) return;
      setSending(true);
      const tempId = `temp-${Date.now()}`;
      const optimistic: ChatMessage = {
        _id: tempId,
        room_id: convId,
        user_id: {
          _id: user._id,
          nickname: user.nickname || "Admin",
          avatar_url: user.avatar_url,
          currentLevel: 0,
        },
        content: content.trim(),
        message_type: "text",
        moderation_status: "pending",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        isOptimistic: true,
      };
      setMessages((prev) => [...prev, optimistic]);
      try {
        const res = await sendDirectMessage(convId, content.trim());
        const real = normalizeMessage(res.data);
        setMessages((prev) => {
          // Drop temp bubble and any socket copy that already landed with the real id.
          const filtered = prev.filter(
            (m) => m._id !== tempId && m._id !== real._id,
          );
          return [...filtered, real];
        });
        void refreshConversations();
      } catch (e) {
        console.error(e);
        setMessages((prev) => prev.filter((m) => m._id !== tempId));
        setError("Failed to send — you may not be a participant in this thread");
      } finally {
        setSending(false);
      }
    },
    [user, refreshConversations],
  );

  const deleteMessage = useCallback(async (messageId: string) => {
    try {
      await adminDeleteDirectMessage(messageId);
      setMessages((prev) => prev.filter((m) => m._id !== messageId));
    } catch (e) {
      console.error(e);
      setError("Failed to delete message");
    }
  }, []);

  const deleteConversation = useCallback(async () => {
    const convId = activeIdRef.current;
    if (!convId) return;
    try {
      await adminDeleteDirectConversation(convId);
      setActiveConversationId(null);
      setActiveTitle("");
      setMessages([]);
      await refreshConversations();
    } catch (e) {
      console.error(e);
      setError("Failed to delete conversation");
    }
  }, [refreshConversations]);

  const clearActive = useCallback(() => {
    setActiveConversationId(null);
    setActiveTitle("");
    setActiveKind(null);
    setMessages([]);
  }, []);

  return {
    inboxMode,
    setInboxMode,
    conversations,
    loadingList,
    activeConversationId,
    activeTitle,
    activeKind,
    messages,
    loadingMessages,
    hasMoreOlder,
    loadingOlder,
    sending,
    error,
    isConnected,
    refreshConversations,
    openConversation,
    openChatWithUser,
    openOfficialChatWithUser,
    loadOlderMessages,
    send,
    deleteMessage,
    deleteConversation,
    clearActive,
    setError,
  };
}
