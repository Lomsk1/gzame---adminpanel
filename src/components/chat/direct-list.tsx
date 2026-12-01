import React from "react";
import type { DirectConversationListItem } from "../../features/chat/direct.api";

const DEFAULT_AVATAR = "https://api.dicebear.com/7.x/identicon/svg?seed=user";

interface DirectListProps {
  conversations: DirectConversationListItem[];
  activeConversationId: string | null;
  currentUserId?: string;
  onSelect: (
    conversationId: string,
    nickname: string,
    kind?: "peer" | "official",
  ) => void;
  loading?: boolean;
  emptyHint?: React.ReactNode;
}

function conversationLabel(
  conv: DirectConversationListItem,
  currentUserId?: string,
): { title: string; avatarUrl: string; isOfficial: boolean } {
  const isOfficial = conv.kind === "official";
  const participants = conv.participants ?? [];
  if (conv.other_user) {
    return {
      title: isOfficial
        ? `Team · ${conv.other_user.nickname || "User"}`
        : conv.other_user.nickname || "User",
      avatarUrl: conv.other_user.avatar_url || DEFAULT_AVATAR,
      isOfficial,
    };
  }
  if (participants.length >= 2) {
    const names = participants
      .map((p) => p.nickname || (p._id === currentUserId ? "You" : "User"))
      .join(" ↔ ");
    return {
      title: names,
      avatarUrl: participants[0]?.avatar_url || DEFAULT_AVATAR,
      isOfficial,
    };
  }
  const one = participants[0];
  return {
    title: one?.nickname || "Conversation",
    avatarUrl: one?.avatar_url || DEFAULT_AVATAR,
    isOfficial,
  };
}

export const DirectConversationList: React.FC<DirectListProps> = ({
  conversations,
  activeConversationId,
  currentUserId,
  onSelect,
  loading = false,
  emptyHint,
}) => {
  if (loading) {
    return (
      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-14 bg-white/5 rounded-lg animate-pulse" />
        ))}
      </div>
    );
  }

  if (conversations.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-4 text-center">
        <p className="text-sm text-admin-text-dim">
          {emptyHint ?? (
            <>
              No direct chats yet.
              <br />
              <span className="text-xs">
                Click an avatar in a room and choose &quot;Open chat with them&quot;
              </span>
            </>
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-2">
      {conversations.map((conv) => {
        const { title, avatarUrl, isOfficial } = conversationLabel(conv, currentUserId);
        const isActive = activeConversationId === conv._id;
        const hasUnread = (conv.unread_count ?? 0) > 0 && !isActive;
        const preview =
          conv.last_message_preview ||
          conv.last_message?.content ||
          (conv.message_count != null ? `${conv.message_count} messages` : "");

        return (
          <button
            key={conv._id}
            type="button"
            onClick={() => onSelect(conv._id, title, conv.kind)}
            className={`w-full text-left transition-all duration-150 rounded-lg border overflow-hidden ${
              isActive
                ? isOfficial
                  ? "bg-admin-accent/10 border-admin-accent/50 border-l-2 border-l-admin-accent"
                  : "bg-admin-primary/10 border-admin-primary/50 border-l-2 border-l-admin-primary"
                : isOfficial
                  ? "border-admin-accent/20 hover:bg-admin-accent/5 hover:border-admin-accent/40"
                  : "border-admin-border/10 hover:bg-white/5 hover:border-admin-border/30"
            }`}
          >
            <div className="p-3 flex items-center gap-3">
              <div className="shrink-0 relative">
                <img
                  src={avatarUrl}
                  alt=""
                  className={`w-10 h-10 rounded-lg border object-cover ${
                    isOfficial ? "border-admin-accent/40" : "border-admin-primary/20"
                  }`}
                  onError={(e) => {
                    e.currentTarget.src = DEFAULT_AVATAR;
                  }}
                />
                {hasUnread && (
                  <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-admin-primary rounded-full border border-admin-panel" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-sm font-bold truncate ${
                      isActive
                        ? isOfficial
                          ? "text-admin-accent"
                          : "text-admin-primary"
                        : "text-admin-text"
                    }`}
                  >
                    {isOfficial ? (
                      <span className="mr-1.5 inline-block rounded bg-admin-accent/20 px-1 py-0.5 text-[9px] font-black uppercase tracking-wider text-admin-accent">
                        Team
                      </span>
                    ) : null}
                    {title}
                  </span>
                  {hasUnread && (
                    <span className="text-[10px] bg-admin-primary text-admin-bg px-1.5 py-0.5 rounded shrink-0">
                      {conv.unread_count > 99 ? "99+" : conv.unread_count}
                    </span>
                  )}
                </div>
                {preview ? (
                  <p className="mt-0.5 text-[11px] text-admin-text-dim truncate">{preview}</p>
                ) : null}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
};
