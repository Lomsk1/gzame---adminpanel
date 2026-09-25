import React, { useEffect, useRef } from "react";

export interface ChatUserMinimal {
  _id: string;
  nickname?: string;
  avatar_url?: string;
}

interface AvatarMenuProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  user: ChatUserMinimal | null;
  onClose: () => void;
  onOpenProfile: (userId: string) => void;
  onOpenChat?: (userId: string, nickname?: string) => void;
  isChatBlocked?: boolean;
  onToggleChatBlock?: (userId: string, shouldBlock: boolean) => void;
}

const defaultAvatar = "https://api.dicebear.com/7.x/identicon/svg?seed=user";

export const AvatarMenu: React.FC<AvatarMenuProps> = ({
  open,
  anchorEl,
  user,
  onClose,
  onOpenProfile,
  onOpenChat,
  isChatBlocked = false,
  onToggleChatBlock,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        anchorEl &&
        !anchorEl.contains(e.target as Node)
      ) {
        onClose();
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open, anchorEl, onClose]);

  if (!open || !user) return null;

  return (
    <>
      <div className="fixed inset-0 z-[9990]" aria-hidden />
      <div
        ref={menuRef}
        className="fixed z-[9991] min-w-56 rounded-xl border border-admin-border bg-admin-panel p-2 shadow-xl admin-dialog-in"
        style={
          anchorEl
            ? {
                top: anchorEl.getBoundingClientRect().bottom + 6,
                left: anchorEl.getBoundingClientRect().left,
              }
            : undefined
        }
        role="menu"
      >
        <div className="flex items-center gap-3 border-b border-admin-border/50 pb-2 mb-2">
          <img
            src={user.avatar_url || defaultAvatar}
            alt=""
            className="w-10 h-10 rounded-lg border border-admin-primary/20 object-cover"
          />
          <span className="text-sm font-bold text-admin-text truncate">
            {user.nickname}
          </span>
        </div>
        {onOpenChat ? (
          <button
            type="button"
            onClick={() => {
              onOpenChat(user._id, user.nickname);
              onClose();
            }}
            className="w-full text-left px-3 py-2 text-sm text-admin-text hover:bg-admin-primary/10 rounded-lg transition-colors flex items-center gap-2"
            role="menuitem"
          >
            <span className="text-admin-primary">💬</span>
            Open chat with them
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => {
            onOpenProfile(user._id);
            onClose();
          }}
          className="w-full text-left px-3 py-2 text-sm text-admin-text hover:bg-admin-primary/10 rounded-lg transition-colors flex items-center gap-2"
          role="menuitem"
        >
          <span className="text-admin-primary">👤</span>
          Open user&apos;s profile
        </button>
        {onToggleChatBlock && (
          <button
            type="button"
            onClick={() => {
              onToggleChatBlock(user._id, !isChatBlocked);
              onClose();
            }}
            className={`w-full text-left px-3 py-2 text-sm rounded-lg transition-colors flex items-center gap-2 ${
              isChatBlocked
                ? "text-emerald-300 hover:bg-emerald-500/10"
                : "text-admin-error hover:bg-admin-error/10"
            }`}
            role="menuitem"
          >
            <span>{isChatBlocked ? "✅" : "⛔"}</span>
            {isChatBlocked ? "Unblock from chat" : "Block from chat"}
          </button>
        )}
      </div>
    </>
  );
};
