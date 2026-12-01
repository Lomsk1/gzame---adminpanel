import { useState, useCallback, Suspense, useEffect, useMemo } from "react";
import {
  Await,
  useFetcher,
  useLoaderData,
  useNavigate,
  useRevalidator,
  useSearchParams,
} from "react-router";
import { toast } from "sonner";
import useUserStore from "../../store/user/user";
import { useChatSocket } from "../../hooks/useChatSocket";
import { useAdminDirectChat } from "../../hooks/useAdminDirectChat";
import { GlassCard } from "../../components/cards/card-glass";
import { ChatRoomList } from "../../components/chat/room-list";
import { ChatHeader } from "../../components/chat/header";
import { MessageList } from "../../components/chat/message-list";
import { MessageInput } from "../../components/chat/message-input";
import { OnlineUsersPanel } from "../../components/chat/online-user-panel";
import { AvatarMenu } from "../../components/chat/avatar-menu";
import { DirectConversationList } from "../../components/chat/direct-list";
import { ChatRoomEditorDrawer, type ChatRoomFormData } from "../../components/drawers/room-drawer";
import { deleteRoom } from "../../features/chat/chats.loaders";
import {
  addBlockedWord,
  adminBlockUserFromChat,
  adminUnblockUserFromChat,
  deleteBlockedWord,
  getBlockedWords,
  getChatBlockedUsers,
  type ChatBlockedUserItem,
  type ChatBlockedWordItem,
} from "../../features/chat/moderation.api";
import type { RoomsTypes } from "../../types/chat/chat";
import { AdminPageHeader, AdminPageShell } from "../../components/admin";
import { useAdminT } from "../../store/locale/locale";

type AdminRoom = RoomsTypes["data"][number];
type ChatMode = "rooms" | "direct";

const isPublicRoom = (room: AdminRoom) => room.is_public && room.type !== "private";

export default function AdminChatPage() {
  const { t } = useAdminT();
  const user = useUserStore((state) => state.user);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { roomsData } = useLoaderData() as { roomsData: Promise<RoomsTypes> };
  const fetcher = useFetcher();
  const revalidator = useRevalidator();

  const [mode, setMode] = useState<ChatMode>("rooms");
  const [activeRoom, setActiveRoom] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingRooms, setEditingRooms] = useState<ChatRoomFormData | null>(null);
  const [publicRoomCount, setPublicRoomCount] = useState(0);

  const [avatarMenuUser, setAvatarMenuUser] = useState<{ _id: string; nickname?: string; avatar_url?: string } | null>(null);
  const [avatarMenuAnchor, setAvatarMenuAnchor] = useState<HTMLElement | null>(null);

  const [blockedUsers, setBlockedUsers] = useState<ChatBlockedUserItem[]>([]);
  const [blockedWords, setBlockedWords] = useState<ChatBlockedWordItem[]>([]);
  const [newBlockedWord, setNewBlockedWord] = useState("");
  const isAdmin = user?.role === "admin" || user?.role === "moderator";
  const isFullAdmin = user?.role === "admin";

  const socketData = useChatSocket(mode === "rooms" ? activeRoom : null);
  const direct = useAdminDirectChat();

  // Deep-link from dossier: /rooms?tab=direct&team=1&userId=…
  useEffect(() => {
    const tab = searchParams.get("tab");
    const team = searchParams.get("team");
    const userId = searchParams.get("userId");
    const nickname = searchParams.get("nickname") || undefined;
    if (tab !== "direct") return;

    setMode("direct");
    if (team === "1" && userId) {
      void direct.openOfficialChatWithUser(userId, nickname).finally(() => {
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete("userId");
            next.delete("nickname");
            next.set("tab", "direct");
            next.set("team", "1");
            return next;
          },
          { replace: true },
        );
      });
    } else if (team === "1") {
      direct.setInboxMode("team");
    }
    // Intentionally once on mount / when query changes for deep-link open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams.get("tab"), searchParams.get("team"), searchParams.get("userId")]);

  useEffect(() => {
    roomsData
      .then((resolved) => {
        const publicRooms = (Array.isArray(resolved?.data) ? resolved.data : []).filter(isPublicRoom);
        setPublicRoomCount(publicRooms.length);
        if (publicRooms.length === 0) {
          if (activeRoom) setActiveRoom(null);
          return;
        }
        if (!activeRoom || !publicRooms.some((room) => room._id === activeRoom)) {
          setActiveRoom(publicRooms[0]._id);
        }
      })
      .catch(console.error);
  }, [roomsData, activeRoom, user]);

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data && (fetcher.data as { success?: boolean }).success) {
      revalidator.revalidate();
    }
  }, [fetcher.state, fetcher.data, revalidator, user]);

  const refreshModerationData = useCallback(() => {
    if (!isAdmin) return;
    getChatBlockedUsers()
      .then((res) => setBlockedUsers(Array.isArray(res.data) ? res.data : []))
      .catch(console.error);
    getBlockedWords()
      .then((res) => setBlockedWords(Array.isArray(res.data) ? res.data : []))
      .catch(console.error);
  }, [isAdmin]);

  useEffect(() => {
    refreshModerationData();
  }, [refreshModerationData]);

  const blockedUserIdSet = useMemo(
    () => new Set(blockedUsers.map((x) => x.user_id?._id).filter(Boolean)),
    [blockedUsers]
  );

  const handleOpenProfile = useCallback((userId: string) => {
    setAvatarMenuUser(null);
    setAvatarMenuAnchor(null);
    navigate("/users", { state: { openUserId: userId } });
  }, [navigate]);

  const handleOpenChat = useCallback(
    async (userId: string, nickname?: string) => {
      setAvatarMenuUser(null);
      setAvatarMenuAnchor(null);
      setMode("direct");
      try {
        await direct.openChatWithUser(userId, nickname);
        toast.success(t("chat.dmOpened"));
      } catch {
        toast.error(t("chat.dmOpenFailed"));
      }
    },
    [direct, t],
  );

  const handleAvatarClick = useCallback((u: { _id: string; nickname?: string; avatar_url?: string }, anchorEl: HTMLElement) => {
    if (u._id === user?._id) return;
    setAvatarMenuUser(u);
    setAvatarMenuAnchor(anchorEl);
  }, [user?._id]);

  const handleTerminateRoom = useCallback(async () => {
    if (!activeRoom) return;
    try {
      await deleteRoom(activeRoom);
      setActiveRoom(null);
      revalidator.revalidate();
    } catch (error) {
      console.error(error);
    }
  }, [activeRoom, revalidator]);

  const handleSave = (data: ChatRoomFormData) => {
    const isUpdate = !!editingRooms?._id;
    const formData = new FormData();

    formData.append("intent", isUpdate ? "update" : "create");
    if (isUpdate) formData.append("id", editingRooms._id!);
    if (!isUpdate) formData.append("created_by", user!._id);
    formData.append("payload", JSON.stringify(data));

    fetcher.submit(formData, { method: "POST" });
    setIsDrawerOpen(false);
    setEditingRooms(null);
  };

  const handleToggleChatBlock = useCallback(async (userId: string, shouldBlock: boolean) => {
    try {
      if (shouldBlock) {
        await adminBlockUserFromChat(userId, "Blocked by admin from public room panel");
      } else {
        await adminUnblockUserFromChat(userId);
      }
      refreshModerationData();
    } catch (error) {
      console.error(error);
    }
  }, [refreshModerationData]);

  const handleAddBlockedWord = useCallback(async () => {
    const value = newBlockedWord.trim();
    if (!value) return;
    try {
      await addBlockedWord(value);
      setNewBlockedWord("");
      refreshModerationData();
    } catch (error) {
      console.error(error);
    }
  }, [newBlockedWord, refreshModerationData]);

  const handleSendMessage = useCallback((content: string) => {
    if (mode === "direct") {
      void direct.send(content);
      return;
    }
    socketData.sendMessage(content);
  }, [mode, direct, socketData]);

  if (!user) {
    return (
      <div className="h-screen bg-black flex items-center justify-center text-admin-primary font-mono tracking-widest animate-pulse">
        [!] {t("chat.authRequired")}
      </div>
    );
  }

  const connectionOk = mode === "direct" ? direct.isConnected : socketData.isConnected;

  const isDirectParticipant = useMemo(() => {
    if (!direct.activeConversationId || !user?._id) return false;
    // Official Team threads: any staff can send (server auto-adds participant).
    if (direct.activeKind === "official") return true;
    const conv = direct.conversations.find((c) => c._id === direct.activeConversationId);
    if (!conv) return true; // newly opened before list refresh
    if (conv.kind === "official") return true;
    return (conv.participants ?? []).some((p) => p._id === user._id);
  }, [
    direct.activeConversationId,
    direct.activeKind,
    direct.conversations,
    user?._id,
  ]);

  const canSendDirect = isDirectParticipant && !direct.sending;

  return (
    <AdminPageShell noPadding className="space-y-6 p-2">
      <AdminPageHeader
        title={t("pages.chat.title")}
        badge={
          <div className="inline-flex items-center gap-2 rounded-xl border border-admin-primary/30 bg-admin-primary/10 px-3 py-2 text-xs text-admin-primary mb-2">
            <span className="h-2 w-2 rounded-full bg-admin-success" />
            {t("chat.liveModeration")}
          </div>
        }
      />

      <div className="flex flex-wrap gap-2">
        {([
          { id: "rooms" as const, label: t("chat.tabRooms") },
          { id: "direct" as const, label: t("chat.tabDirect") },
        ]).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMode(tab.id)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold border transition-colors ${
              mode === tab.id
                ? "border-admin-primary bg-admin-primary/15 text-admin-primary"
                : "border-admin-border text-admin-text-dim hover:text-admin-text"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <section className="grid grid-cols-1 md:grid-cols-4 gap-4 admin-fade-up" style={{ animationDelay: "80ms" }}>
        <MetricCard
          label={t("chat.scope")}
          value={mode === "direct" ? t("chat.scopeDirect") : t("chat.scopePublic")}
        />
        <MetricCard
          label={mode === "direct" ? t("chat.conversations") : t("chat.rooms")}
          value={String(mode === "direct" ? direct.conversations.length : publicRoomCount)}
        />
        <MetricCard
          label={t("chat.onlineUsers")}
          value={String(mode === "rooms" ? socketData.onlineUsers.length : "—")}
        />
        <MetricCard
          label={t("chat.connection")}
          value={connectionOk ? t("chat.healthy") : t("chat.reconnecting")}
        />
      </section>

      {direct.error ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-sm text-rose-200">
          {direct.error}
          <button type="button" className="ml-3 underline" onClick={() => direct.setError(null)}>
            dismiss
          </button>
        </div>
      ) : null}

      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 min-h-[70vh]">
        <div className="xl:col-span-3">
          <div className="h-full min-h-[65vh]">
            {mode === "rooms" ? (
              <Suspense
                fallback={
                  <GlassCard className="h-full">
                    <div className="space-y-3 animate-pulse">
                      <div className="h-4 w-32 rounded bg-admin-primary/20" />
                      {[...Array(6)].map((_, i) => (
                        <div key={i} className="h-12 rounded-lg bg-admin-bg/40" />
                      ))}
                    </div>
                  </GlassCard>
                }
              >
                <Await resolve={roomsData}>
                  {(resolvedData: RoomsTypes) => {
                    const publicRooms = (Array.isArray(resolvedData?.data) ? resolvedData.data : []).filter(isPublicRoom);
                    return (
                      <ChatRoomList
                        rooms={publicRooms}
                        activeRoom={activeRoom}
                        onSelectRoom={(id) => {
                          setActiveRoom(id);
                        }}
                        onCreateRoom={isFullAdmin ? () => setIsDrawerOpen(true) : undefined}
                        title={t("chat.roomDirectory")}
                        description={t("chat.roomDirectoryDesc")}
                        emptyMessage={t("chat.noPublicRooms")}
                      />
                    );
                  }}
                </Await>
              </Suspense>
            ) : (
              <GlassCard className="h-full overflow-hidden border-admin-border/40" noContentPadding>
                <div className="flex h-full flex-col">
                  <div className="border-b border-admin-border/40 px-4 py-3 space-y-2">
                    <h3 className="text-sm font-semibold text-admin-text">
                      {direct.inboxMode === "team"
                        ? t("chat.teamInbox")
                        : t("chat.directInbox")}
                    </h3>
                    <p className="text-[11px] text-admin-text-dim">
                      {direct.inboxMode === "team"
                        ? t("chat.teamInboxDesc")
                        : t("chat.directInboxDesc")}
                    </p>
                    <div className="flex gap-1.5">
                      {(
                        [
                          { id: "team" as const, label: t("chat.inboxTeam") },
                          { id: "all" as const, label: t("chat.inboxAll") },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => direct.setInboxMode(tab.id)}
                          className={`rounded-lg px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider border transition-colors ${
                            direct.inboxMode === tab.id
                              ? "border-admin-accent/50 bg-admin-accent/15 text-admin-accent"
                              : "border-admin-border text-admin-text-dim hover:text-admin-text"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <DirectConversationList
                    conversations={direct.conversations}
                    activeConversationId={direct.activeConversationId}
                    currentUserId={user._id}
                    loading={direct.loadingList}
                    emptyHint={
                      direct.inboxMode === "team"
                        ? t("chat.teamInboxEmpty")
                        : undefined
                    }
                    onSelect={(id, title, kind) => {
                      void direct.openConversation(id, title, kind);
                    }}
                  />
                </div>
              </GlassCard>
            )}
          </div>
        </div>

        <div className="xl:col-span-6">
          <GlassCard className="h-[70vh] overflow-hidden border-admin-border/40" noContentPadding>
            {mode === "rooms" ? (
              <Suspense
                fallback={
                  <div className="h-full flex items-center justify-center text-sm text-admin-text-dim">
                    {t("chat.loadingRoom")}
                  </div>
                }
              >
                <Await resolve={roomsData}>
                  {(resolvedData: RoomsTypes) => {
                    const publicRooms = (Array.isArray(resolvedData?.data) ? resolvedData.data : []).filter(isPublicRoom);
                    const currentRoom = publicRooms.find((room) => room._id === activeRoom);

                    if (!currentRoom) {
                      return (
                        <div className="h-full flex items-center justify-center p-6 text-center">
                          <div>
                            <h3 className="text-lg font-bold text-admin-text">{t("chat.noRoomSelected")}</h3>
                            <p className="mt-2 text-sm text-admin-text-dim">
                              {t("chat.selectRoomHint")}
                            </p>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div className="h-full min-h-0 flex flex-col">
                        <ChatHeader
                          roomName={currentRoom.name}
                          roomType={t("chat.roomTypePublic")}
                          participantCount={socketData.onlineUsers.length}
                          isConnected={socketData.isConnected}
                          onRefresh={socketData.reconnect}
                          onDelete={isFullAdmin ? handleTerminateRoom : undefined}
                        />

                        <MessageList
                          messages={socketData.messages}
                          currentUserId={user._id}
                          canDeleteAnyMessage={isAdmin}
                          onDeleteMessage={socketData.deleteMessage}
                          onAvatarClick={isAdmin ? handleAvatarClick : undefined}
                          onLoadOlder={socketData.loadOlderMessages}
                          hasMoreOlder={socketData.hasMoreOlder}
                          loadingOlder={socketData.loadingOlder}
                        />

                        <div className="border-t border-admin-border/30 bg-admin-panel/30 p-4">
                          <MessageInput
                            onSubmit={handleSendMessage}
                            onTypingStart={socketData.startTyping}
                            onTypingStop={socketData.stopTyping}
                            isConnected={socketData.isConnected}
                            placeholder={t("chat.typeInRoom")}
                          />
                        </div>
                      </div>
                    );
                  }}
                </Await>
              </Suspense>
            ) : !direct.activeConversationId ? (
              <div className="h-full flex items-center justify-center p-6 text-center">
                <div>
                  <h3 className="text-lg font-bold text-admin-text">{t("chat.noDmSelected")}</h3>
                  <p className="mt-2 text-sm text-admin-text-dim max-w-sm mx-auto">
                    {t("chat.selectDmHint")}
                  </p>
                </div>
              </div>
            ) : (
              <div className="h-full min-h-0 flex flex-col">
                <ChatHeader
                  roomName={direct.activeTitle || t("chat.directChat")}
                  roomType={t("chat.roomTypeDirect")}
                  participantCount={2}
                  isConnected={direct.isConnected}
                  onRefresh={() => {
                    if (direct.activeConversationId) {
                      void direct.openConversation(direct.activeConversationId, direct.activeTitle);
                    }
                  }}
                  onDelete={
                    isFullAdmin
                      ? () => {
                          if (confirm(t("chat.deleteDmConfirm"))) {
                            void direct.deleteConversation();
                          }
                        }
                      : undefined
                  }
                />

                {direct.loadingMessages ? (
                  <div className="flex-1 flex items-center justify-center text-sm text-admin-text-dim">
                    {t("chat.loadingRoom")}
                  </div>
                ) : (
                  <MessageList
                    messages={direct.messages}
                    currentUserId={user._id}
                    canDeleteAnyMessage
                    onDeleteMessage={(id) => void direct.deleteMessage(id)}
                    onAvatarClick={handleAvatarClick}
                    onLoadOlder={direct.loadOlderMessages}
                    hasMoreOlder={direct.hasMoreOlder}
                    loadingOlder={direct.loadingOlder}
                  />
                )}

                <div className="border-t border-admin-border/30 bg-admin-panel/30 p-4">
                  <MessageInput
                    onSubmit={handleSendMessage}
                    onTypingStart={() => {}}
                    onTypingStop={() => {}}
                    isConnected={canSendDirect}
                    placeholder={
                      isDirectParticipant
                        ? t("chat.typeDirect")
                        : t("chat.dmReadOnly")
                    }
                  />
                </div>
              </div>
            )}
          </GlassCard>
        </div>

        <div className="xl:col-span-3 space-y-4">
          {mode === "rooms" ? (
            <GlassCard className="h-[38vh] overflow-hidden border-admin-border/40">
              <OnlineUsersPanel
                users={socketData.onlineUsers}
                title={t("chat.participants")}
                onAvatarClick={isAdmin ? (u, el) => handleAvatarClick(u, el) : undefined}
              />
            </GlassCard>
          ) : (
            <GlassCard className="border-admin-border/40">
              <h4 className="text-sm font-semibold text-admin-text mb-2">{t("chat.dmTipsTitle")}</h4>
              <ul className="space-y-2 text-xs text-admin-text-dim list-disc pl-4">
                <li>{t("chat.dmTip1")}</li>
                <li>{t("chat.dmTip2")}</li>
                <li>{t("chat.dmTip3")}</li>
              </ul>
            </GlassCard>
          )}

          {isAdmin && (
            <GlassCard className="border-admin-border/40">
              <h4 className="text-sm font-semibold text-admin-text mb-3">{t("chat.blockedWords")}</h4>
              <div className="flex gap-2">
                <input
                  value={newBlockedWord}
                  onChange={(e) => setNewBlockedWord(e.target.value)}
                  placeholder={t("chat.addBlockedWordPh")}
                  className="flex-1 rounded-lg border border-admin-border bg-admin-bg/40 px-2 py-1.5 text-xs text-admin-text outline-none focus:ring-1 ring-admin-primary/40"
                />
                <button
                  type="button"
                  onClick={handleAddBlockedWord}
                  className="rounded-lg bg-admin-primary px-3 py-1.5 text-xs font-semibold text-admin-bg hover:bg-admin-accent transition-colors"
                >
                  {t("common.add")}
                </button>
              </div>
              <div className="mt-3 max-h-24 space-y-1 overflow-y-auto custom-scrollbar">
                {blockedWords.map((word) => (
                  <div key={word._id} className="flex items-center justify-between rounded border border-admin-border/30 bg-admin-bg/20 px-2 py-1 text-xs">
                    <span className="truncate">{word.word}</span>
                    <button
                      type="button"
                      onClick={() => deleteBlockedWord(word._id).then(refreshModerationData).catch(console.error)}
                      className="text-admin-error hover:underline"
                    >
                      {t("chat.remove")}
                    </button>
                  </div>
                ))}
                {blockedWords.length === 0 && <p className="text-xs text-admin-text-dim">{t("chat.noBlockedWords")}</p>}
              </div>
            </GlassCard>
          )}

          {isAdmin && (
            <GlassCard className="border-admin-border/40">
              <h4 className="text-sm font-semibold text-admin-text mb-3">{t("chat.blockedUsers")}</h4>
              <div className="max-h-28 overflow-y-auto custom-scrollbar space-y-1">
                {blockedUsers.length === 0 && <p className="text-xs text-admin-text-dim">{t("chat.noBlockedUsers")}</p>}
                {blockedUsers.map((item) => (
                  <div key={item._id} className="flex items-center justify-between gap-2 rounded border border-admin-border/30 bg-admin-bg/20 px-2 py-1 text-xs">
                    <span className="truncate">{item.user_id?.nickname || item.user_id?._id}</span>
                    <button
                      type="button"
                      onClick={() => handleToggleChatBlock(item.user_id._id, false)}
                      className="text-admin-success hover:underline"
                    >
                      {t("chat.unblock")}
                    </button>
                  </div>
                ))}
              </div>
            </GlassCard>
          )}
        </div>
      </section>

      {isDrawerOpen && (
        <ChatRoomEditorDrawer
          config={editingRooms}
          onClose={() => setIsDrawerOpen(false)}
          onSave={handleSave}
          isSubmitting={fetcher.state !== "idle"}
        />
      )}

      <AvatarMenu
        open={!!avatarMenuUser && !!avatarMenuAnchor}
        anchorEl={avatarMenuAnchor}
        user={avatarMenuUser}
        onClose={() => {
          setAvatarMenuUser(null);
          setAvatarMenuAnchor(null);
        }}
        onOpenProfile={handleOpenProfile}
        onOpenChat={handleOpenChat}
        isChatBlocked={avatarMenuUser ? blockedUserIdSet.has(avatarMenuUser._id) : false}
        onToggleChatBlock={handleToggleChatBlock}
      />
    </AdminPageShell>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-admin-border/40 bg-admin-panel/40 px-4 py-3">
      <p className="text-[10px] uppercase tracking-widest text-admin-text-dim">{label}</p>
      <p className="mt-1 text-lg font-bold text-admin-text">{value}</p>
    </div>
  );
}
