import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { io, type Socket } from "socket.io-client";
import {
  chatApi,
  type ChatConversation,
  type ChatMessage,
  type ChatPerson,
} from "../lib/chat.api";
import { apiBaseUrl } from "../lib/api-client";
import { staffAuthApi } from "../lib/staff-auth.api";

type TypingEvent = {
  conversationId: string;
  userId: string;
  firstName: string;
  lastName: string;
  active: boolean;
};
type ReadEvent = { conversationId: string; userId: string; lastReadAt: string };

function initials(person: Pick<ChatPerson, "firstName" | "lastName">) {
  return `${person.firstName.charAt(0)}${person.lastName.charAt(0)}`.toUpperCase();
}

function fullName(person: Pick<ChatPerson, "firstName" | "lastName">) {
  return `${person.firstName} ${person.lastName}`.trim();
}

function formatTime(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const today = new Date();
  if (date.toDateString() === today.toDateString()) {
    return new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  }
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
  }).format(date);
}

function formatMessageTime(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function conversationTitle(
  conversation: ChatConversation,
  currentUserId: string,
) {
  if (conversation.type === "GROUP")
    return conversation.title || "Studio group";
  const person =
    conversation.otherParticipants[0] ??
    conversation.participants.find((item) => item.id !== currentUserId);
  return person ? fullName(person) : "Conversation";
}

function conversationInitials(
  conversation: ChatConversation,
  currentUserId: string,
) {
  if (conversation.type === "GROUP") return "GP";
  const person =
    conversation.otherParticipants[0] ??
    conversation.participants.find((item) => item.id !== currentUserId);
  return person ? initials(person) : "OB";
}

function Icon({
  name,
  className = "h-5 w-5",
}: {
  name:
    | "search"
    | "plus"
    | "send"
    | "arrow-left"
    | "x"
    | "users"
    | "message"
    | "check"
    | "loader"
    | "edit";
  className?: string;
}) {
  const paths = {
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </>
    ),
    plus: (
      <>
        <path d="M12 5v14M5 12h14" />
      </>
    ),
    send: (
      <>
        <path d="m22 2-7 20-4-9-9-4Z" />
        <path d="M22 2 11 13" />
      </>
    ),
    "arrow-left": (
      <>
        <path d="m15 18-6-6 6-6" />
        <path d="M9 12h12" />
      </>
    ),
    x: (
      <>
        <path d="m18 6-12 12M6 6l12 12" />
      </>
    ),
    users: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="10" cy="7" r="4" />
        <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
    message: (
      <>
        <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    loader: (
      <>
        <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83m8.48 8.48 2.83 2.83M2 12h4m12 0h4M4.93 19.07l2.83-2.83m8.48-8.48 2.83-2.83" />
      </>
    ),
    edit: (
      <>
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z" />
      </>
    ),
  };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {paths[name]}
    </svg>
  );
}

export function StaffChatPage() {
  const [userId, setUserId] = useState("");
  const [canCreateGroup, setCanCreateGroup] = useState(false);
  const [canSendMessages, setCanSendMessages] = useState(false);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messageDraft, setMessageDraft] = useState("");
  const [conversationSearch, setConversationSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [connectionState, setConnectionState] = useState<
    "connecting" | "connected" | "offline"
  >("connecting");
  const [error, setError] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerMode, setComposerMode] = useState<"DIRECT" | "GROUP">(
    "DIRECT",
  );
  const [directorySearch, setDirectorySearch] = useState("");
  const [directory, setDirectory] = useState<ChatPerson[]>([]);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [groupTitle, setGroupTitle] = useState("");
  const [creatingConversation, setCreatingConversation] = useState(false);
  const [mobileConversationOpen, setMobileConversationOpen] = useState(false);
  const [typingUsers, setTypingUsers] = useState<TypingEvent[]>([]);
  const socketRef = useRef<Socket | null>(null);
  const conversationsRef = useRef<ChatConversation[]>([]);
  const activeIdRef = useRef<string | null>(null);
  const userIdRef = useRef("");
  const typingTimerRef = useRef<number | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const refreshConversations = useCallback(async () => {
    const response = await chatApi.conversations();
    setConversations(response.data);
  }, []);

  // Keep the refs current for Socket.IO event handlers.
  useEffect(() => {
    activeIdRef.current = activeConversationId;
  }, [activeConversationId]);

  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  // Load messages only for the currently selected conversation.
  useEffect(() => {
    const conversationId = activeConversationId;

    if (conversationId === null) {
      setMessages([]);
      setMessagesLoading(false);
      return;
    }

    let mounted = true;

    async function loadMessages(id: string) {
      setMessagesLoading(true);
      setError("");
      setMessages([]);

      try {
        const response = await chatApi.messages(id);

        if (!mounted) return;

        setMessages(response.data);

        await chatApi.markRead(id).catch(() => undefined);

        if (mounted) {
          await refreshConversations().catch(() => undefined);
        }
      } catch (cause) {
        if (mounted) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load messages.",
          );
        }
      } finally {
        if (mounted) {
          setMessagesLoading(false);
        }
      }
    }

    void loadMessages(conversationId);

    setTypingUsers((current) =>
      current.filter((item) => item.conversationId !== conversationId),
    );

    return () => {
      mounted = false;
    };
  }, [activeConversationId, refreshConversations]);

  useEffect(() => {
    let mounted = true;
    async function initialise() {
      try {
        const [profile, list] = await Promise.all([
          staffAuthApi.me(),
          chatApi.conversations(),
        ]);
        if (!mounted) return;
        setUserId(profile.data.id);
        setCanCreateGroup(
          profile.data.permissions.includes("chat.groups.create"),
        );
        setCanSendMessages(profile.data.permissions.includes("chat.send"));
        setConversations(list.data);
      } catch (cause) {
        if (mounted)
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load team conversations.",
          );
      } finally {
        if (mounted) setLoading(false);
      }
    }
    void initialise();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const apiUrl = new URL(apiBaseUrl());
    const apiPath = apiUrl.pathname.replace(/\/+$/, "");
    const socket = io(apiUrl.origin, {
      path: `${apiPath}/socket.io`,
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 800,
      reconnectionDelayMax: 5000,
    });
    socketRef.current = socket;
    socket.on("connect", () => setConnectionState("connected"));
    socket.on("disconnect", () => setConnectionState("offline"));
    socket.on("connect_error", () => setConnectionState("offline"));
    socket.on("chat:message", (message: ChatMessage) => {
      const exists = conversationsRef.current.some(
        (conversation) => conversation.id === message.conversationId,
      );
      if (!exists) {
        void refreshConversations();
      } else {
        const isOpen = activeIdRef.current === message.conversationId;
        setConversations((current) =>
          current
            .map((conversation) =>
              conversation.id === message.conversationId
                ? {
                    ...conversation,
                    lastMessage: message,
                    lastMessageAt: message.createdAt,
                    unreadCount:
                      isOpen || message.senderId === userIdRef.current
                        ? conversation.unreadCount
                        : conversation.unreadCount + 1,
                  }
                : conversation,
            )
            .sort(
              (a, b) =>
                new Date(b.lastMessageAt ?? b.createdAt).getTime() -
                new Date(a.lastMessageAt ?? a.createdAt).getTime(),
            ),
        );
      }
      if (activeIdRef.current === message.conversationId) {
        setMessages((current) =>
          current.some((item) => item.id === message.id)
            ? current
            : [...current, message],
        );
        if (message.senderId !== userIdRef.current) {
          void chatApi.markRead(message.conversationId).catch(() => undefined);
        }
      }
    });
    socket.on("chat:conversation", () => {
      void refreshConversations();
    });
    socket.on("chat:read", (event: ReadEvent) => {
      if (event.userId === userIdRef.current) return;
      setConversations((current) =>
        current.map((conversation) =>
          conversation.id === event.conversationId
            ? {
                ...conversation,
                participants: conversation.participants.map((participant) =>
                  participant.id === event.userId
                    ? { ...participant, lastReadAt: event.lastReadAt }
                    : participant,
                ),
              }
            : conversation,
        ),
      );
    });
    socket.on("chat:typing", (event: TypingEvent) => {
      if (event.userId === userIdRef.current) return;
      setTypingUsers((current) => {
        const withoutUser = current.filter(
          (item) =>
            item.userId !== event.userId ||
            item.conversationId !== event.conversationId,
        );
        return event.active ? [...withoutUser, event] : withoutUser;
      });
    });
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [refreshConversations]);



  useEffect(() => {
    if (activeConversationId && socketRef.current?.connected) {
      socketRef.current.emit("chat:subscribe", {
        conversationId: activeConversationId,
      });
    }
  }, [activeConversationId, connectionState]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, typingUsers]);

  useEffect(() => {
    if (!composerOpen) return;
    let mounted = true;
    setDirectoryLoading(true);
    const timer = window.setTimeout(() => {
      void chatApi
        .directory(directorySearch)
        .then((response) => {
          if (mounted) setDirectory(response.data);
        })
        .catch((cause: unknown) => {
          if (mounted)
            setError(
              cause instanceof Error
                ? cause.message
                : "Unable to search staff.",
            );
        })
        .finally(() => {
          if (mounted) setDirectoryLoading(false);
        });
    }, 220);
    return () => {
      mounted = false;
      window.clearTimeout(timer);
    };
  }, [composerOpen, directorySearch]);

  const activeConversation =
    conversations.find(
      (conversation) => conversation.id === activeConversationId,
    ) ?? null;
  const filteredConversations = useMemo(() => {
    const term = conversationSearch.trim().toLowerCase();
    if (!term) return conversations;
    return conversations.filter((conversation) => {
      const title = conversationTitle(conversation, userId).toLowerCase();
      const lastMessage = conversation.lastMessage?.body.toLowerCase() ?? "";
      return title.includes(term) || lastMessage.includes(term);
    });
  }, [conversationSearch, conversations, userId]);

  async function openConversation(conversationId: string) {
    setActiveConversationId(conversationId);
    setMobileConversationOpen(true);
  }

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = messageDraft.trim();
    if (!activeConversationId || !body || sending) return;
    setSending(true);
    setError("");
    try {
      const response = await chatApi.send(activeConversationId, body);
      setMessages((current) =>
        current.some((item) => item.id === response.data.id)
          ? current
          : [...current, response.data],
      );
      setMessageDraft("");
      void refreshConversations();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Message could not be sent.",
      );
    } finally {
      setSending(false);
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      const form = event.currentTarget.form;
      form?.requestSubmit();
    }
    if (activeConversationId && socketRef.current?.connected) {
      socketRef.current.emit("chat:typing", {
        conversationId: activeConversationId,
        active: true,
      });
      if (typingTimerRef.current !== null)
        window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = window.setTimeout(() => {
        socketRef.current?.emit("chat:typing", {
          conversationId: activeConversationId,
          active: false,
        });
      }, 1100);
    }
  }

  function stopTyping() {
    if (activeConversationId)
      socketRef.current?.emit("chat:typing", {
        conversationId: activeConversationId,
        active: false,
      });
    if (typingTimerRef.current !== null)
      window.clearTimeout(typingTimerRef.current);
  }

  async function startDirect(person: ChatPerson) {
    setCreatingConversation(true);
    setError("");
    try {
      const response = await chatApi.direct(person.id);
      await refreshConversations();
      setActiveConversationId(response.data.id);
      setMobileConversationOpen(true);
      setComposerOpen(false);
      setDirectorySearch("");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to start conversation.",
      );
    } finally {
      setCreatingConversation(false);
    }
  }

  async function createGroup() {
    if (
      groupTitle.trim().length < 2 ||
      selectedMembers.length < 1 ||
      creatingConversation
    )
      return;
    setCreatingConversation(true);
    setError("");
    try {
      const response = await chatApi.group({
        title: groupTitle.trim(),
        participantIds: selectedMembers,
      });
      await refreshConversations();
      setActiveConversationId(response.data.id);
      setMobileConversationOpen(true);
      setComposerOpen(false);
      setDirectorySearch("");
      setGroupTitle("");
      setSelectedMembers([]);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to create group.",
      );
    } finally {
      setCreatingConversation(false);
    }
  }

  function toggleMember(user: ChatPerson) {
    setSelectedMembers((current) =>
      current.includes(user.id)
        ? current.filter((id) => id !== user.id)
        : [...current, user.id],
    );
  }

  const activeTyping = typingUsers.filter(
    (item) => item.conversationId === activeConversationId,
  );
  const otherPeople = activeConversation?.otherParticipants ?? [];
  const activeSubtitle =
    activeConversation?.type === "GROUP"
      ? `${activeConversation.participants.length} team members`
      : otherPeople[0]
        ? (otherPeople[0].email ?? "Studio teammate")
        : "Private team conversation";

  if (loading) {
    return (
      <div className="grid min-h-[70vh] place-items-center text-sm text-[#829196]">
        Loading team chat…
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-[calc(100dvh-6rem)] max-w-[1500px] flex-col px-3 py-4 sm:px-6 sm:py-6 xl:h-screen xl:px-8 xl:py-7">
      <header className="mb-4 flex shrink-0 items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#b08c5d]">
            Studio workspace
          </p>
          <h1 className="mt-1 font-serif text-2xl text-[#355666] sm:text-3xl">
            Team chat
          </h1>
          <p className="mt-1 hidden text-xs text-[#91a09f] sm:block">
            Keep studio conversations and coordination in one place.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`hidden items-center gap-2 rounded-full px-3 py-2 text-[10px] font-semibold sm:inline-flex ${connectionState === "connected" ? "bg-[#edf5ef] text-[#417562]" : "bg-[#fbf4e9] text-[#9a7a4a]"}`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${connectionState === "connected" ? "bg-[#5b9b76]" : "bg-[#d0a45f]"}`}
            />
            {connectionState === "connected"
              ? "Live connection"
              : connectionState === "connecting"
                ? "Connecting…"
                : "Reconnecting…"}
          </span>
          {canSendMessages && (
            <button
              type="button"
              onClick={() => {
                setComposerMode("DIRECT");
                setComposerOpen(true);
              }}
              className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#315f5a] px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-[#274f4b]"
            >
              <Icon name="plus" className="h-4 w-4" />
              <span>New chat</span>
            </button>
          )}
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="mb-3 flex items-start justify-between gap-3 rounded-xl border border-[#eedbd2] bg-[#fff7f3] px-4 py-3 text-xs text-[#a45e4d]"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>
      )}

      <section className="grid min-h-0 flex-1 overflow-hidden rounded-[26px] border border-[#e4e9df] bg-white shadow-[0_14px_45px_rgba(52,75,65,0.06)] md:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)]">
        <aside
          className={`${mobileConversationOpen ? "hidden md:flex" : "flex"} min-h-0 flex-col border-r border-[#edf0e9] bg-[#fff]`}
        >
          <div className="border-b border-[#edf0e9] p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#355666]">
                  Messages
                </h2>
                <p className="mt-1 text-[10px] text-[#98a6a0]">
                  Your staff conversations
                </p>
              </div>
              <button
                type="button"
                onClick={() => refreshConversations().catch(() => undefined)}
                className="grid h-9 w-9 place-items-center rounded-full text-[#77908a] hover:bg-[#f4f7f2]"
                aria-label="Refresh conversations"
              >
                <Icon name="loader" className="h-4 w-4" />
              </button>
            </div>
            <label className="relative mt-4 block">
              <span className="sr-only">Search conversations</span>
              <Icon
                name="search"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9aaba5]"
              />
              <input
                value={conversationSearch}
                onChange={(event) => setConversationSearch(event.target.value)}
                placeholder="Search messages or people"
                className="min-h-11 w-full rounded-xl border border-[#e7ece5] bg-[#fafbf8] pl-9 pr-3 text-xs text-[#355666] outline-none placeholder:text-[#a6b1aa] focus:border-[#91b3a0]"
              />
            </label>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {filteredConversations.length === 0 ? (
              <div className="grid min-h-52 place-items-center px-5 text-center">
                <div>
                  <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#f2f6f0] text-[#77958a]">
                    <Icon name="message" />
                  </span>
                  <p className="mt-3 text-xs font-semibold text-[#526e69]">
                    No conversations yet
                  </p>
                  <p className="mt-1 text-[10px] leading-5 text-[#97a69f]">
                    Start a private conversation with a teammate.
                  </p>
                  {canSendMessages && (
                    <button
                      type="button"
                      onClick={() => setComposerOpen(true)}
                      className="mt-3 text-xs font-semibold text-[#427765]"
                    >
                      Start a chat
                    </button>
                  )}
                </div>
              </div>
            ) : (
              filteredConversations.map((conversation) => {
                const title = conversationTitle(conversation, userId);
                const active = conversation.id === activeConversationId;
                return (
                  <button
                    key={conversation.id}
                    type="button"
                    onClick={() => void openConversation(conversation.id)}
                    className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left transition ${active ? "bg-[#edf4ee]" : "hover:bg-[#f7f9f5]"}`}
                  >
                    <span
                      className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-full text-[11px] font-bold ${conversation.type === "GROUP" ? "bg-[#f7eee0] text-[#98764e]" : "bg-[#e8f0eb] text-[#477768]"}`}
                    >
                      {conversationInitials(conversation, userId)}
                      {conversation.unreadCount > 0 && (
                        <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-[#c88762]" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-[#45635f]">
                          {title}
                        </span>
                        <span className="shrink-0 text-[9px] text-[#a1ada6]">
                          {formatTime(
                            conversation.lastMessageAt ??
                              conversation.createdAt,
                          )}
                        </span>
                      </span>
                      <span className="mt-1 flex items-center justify-between gap-2">
                        <span className="truncate text-[10px] text-[#95a49f]">
                          {conversation.lastMessage
                            ? `${conversation.lastMessage.senderId === userId ? "You: " : ""}${conversation.lastMessage.body}`
                            : conversation.type === "GROUP"
                              ? "Group created"
                              : "Start the conversation"}
                        </span>
                        {conversation.unreadCount > 0 && (
                          <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-[#477969] px-1 text-[9px] font-bold text-white">
                            {conversation.unreadCount > 99
                              ? "99+"
                              : conversation.unreadCount}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
          <div className="border-t border-[#edf0e9] px-4 py-3 text-[10px] text-[#9ba9a1]">
            Private conversations for active studio staff.
          </div>
        </aside>

        <section
          className={`${mobileConversationOpen ? "flex" : "hidden md:flex"} min-h-0 min-w-0 flex-col bg-[#fbfcf9]`}
        >
          {activeConversation ? (
            <>
              <header className="flex shrink-0 items-center gap-3 border-b border-[#edf0e9] bg-white px-4 py-3 sm:px-6 sm:py-4">
                <button
                  type="button"
                  onClick={() => setMobileConversationOpen(false)}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#718c84] hover:bg-[#f3f6f1] md:hidden"
                  aria-label="Back to conversations"
                >
                  <Icon name="arrow-left" />
                </button>
                <span
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-[11px] font-bold ${activeConversation.type === "GROUP" ? "bg-[#f7eee0] text-[#98764e]" : "bg-[#e8f0eb] text-[#477768]"}`}
                >
                  {conversationInitials(activeConversation, userId)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-[#355666]">
                    {conversationTitle(activeConversation, userId)}
                  </span>
                  <span className="mt-0.5 block truncate text-[10px] text-[#98a7a1]">
                    {activeSubtitle}
                  </span>
                </span>
                <span
                  className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[9px] font-semibold sm:inline-flex ${connectionState === "connected" ? "bg-[#edf5ef] text-[#54816a]" : "bg-[#fbf4e9] text-[#9a7a4a]"}`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${connectionState === "connected" ? "bg-[#5b9b76]" : "bg-[#d0a45f]"}`}
                  />
                  {connectionState === "connected" ? "Live" : "Reconnecting"}
                </span>
              </header>
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-7">
                {messagesLoading ? (
                  <div className="grid h-full place-items-center text-xs text-[#98a7a1]">
                    Loading messages…
                  </div>
                ) : messages.length === 0 ? (
                  <div className="grid min-h-full place-items-center text-center">
                    <div>
                      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#edf4ee] text-[#648d7d]">
                        <Icon name="message" className="h-6 w-6" />
                      </span>
                      <p className="mt-4 text-sm font-semibold text-[#526e69]">
                        Start the conversation
                      </p>
                      <p className="mt-1 text-xs text-[#9aa8a2]">
                        Send a message to your studio teammate.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mx-auto flex max-w-3xl flex-col gap-3">
                    {messages.map((message, index) => {
                      const mine = message.senderId === userId;
                      const previous = messages[index - 1];
                      const showSender =
                        !mine &&
                        (!previous || previous.senderId !== message.senderId);
                      return (
                        <div
                          key={message.id}
                          className={`flex ${mine ? "justify-end" : "justify-start"}`}
                        >
                          <div
                            className={`max-w-[88%] sm:max-w-[76%] ${mine ? "items-end" : "items-start"} flex flex-col`}
                          >
                            {showSender && (
                              <span className="mb-1 ml-2 text-[10px] font-semibold text-[#7b938d]">
                                {fullName(message.sender)}
                              </span>
                            )}
                            <div
                              className={`rounded-2xl px-4 py-3 shadow-[0_2px_8px_rgba(50,70,60,0.04)] ${mine ? "rounded-br-md bg-[#315f5a] text-white" : "rounded-bl-md border border-[#e9eee7] bg-white text-[#4b6863]"}`}
                            >
                              <p className="whitespace-pre-wrap break-words text-[12px] leading-5">
                                {message.body}
                              </p>
                            </div>
                            <span className="mt-1 px-2 text-[9px] text-[#a2afa9]">
                              {formatMessageTime(message.createdAt)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={bottomRef} />
                  </div>
                )}
                {activeTyping.length > 0 && (
                  <p className="mt-3 text-[10px] italic text-[#8da19a]">
                    {activeTyping.map((item) => item.firstName).join(", ")}{" "}
                    {activeTyping.length === 1 ? "is" : "are"} typing…
                  </p>
                )}
              </div>
              {canSendMessages ? (
                <form
                  onSubmit={(event) => void handleSend(event)}
                  className="shrink-0 border-t border-[#edf0e9] bg-white p-3 sm:px-5 sm:py-4"
                >
                  <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-[#e4ebe2] bg-[#fbfcf9] p-2 focus-within:border-[#9ab9a5]">
                    <textarea
                      value={messageDraft}
                      onChange={(event) => setMessageDraft(event.target.value)}
                      onKeyDown={handleComposerKeyDown}
                      onBlur={stopTyping}
                      rows={1}
                      maxLength={5000}
                      placeholder="Write a message…"
                      className="max-h-32 min-h-10 flex-1 resize-y bg-transparent px-2 py-2 text-xs leading-5 text-[#45635f] outline-none placeholder:text-[#a4b0aa]"
                    />
                    <button
                      type="submit"
                      disabled={!messageDraft.trim() || sending}
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#315f5a] text-white transition hover:bg-[#274f4b] disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label="Send message"
                    >
                      <Icon name="send" className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="mx-auto mt-2 max-w-3xl text-[9px] text-[#a0ada6]">
                    Enter to send · Shift + Enter for a new line
                  </p>
                </form>
              ) : (
                <div className="border-t border-[#edf0e9] bg-white px-5 py-4 text-center text-[11px] text-[#91a09f]">
                  You have view-only access to team conversations.
                </div>
              )}
            </>
          ) : (
            <div className="grid min-h-full place-items-center px-6 text-center">
              <div className="max-w-sm">
                <span className="mx-auto grid h-16 w-16 place-items-center rounded-[22px] bg-[#edf4ee] text-[#648d7d]">
                  <Icon name="message" className="h-7 w-7" />
                </span>
                <h2 className="mt-5 font-serif text-2xl text-[#355666]">
                  Your studio conversations
                </h2>
                <p className="mt-2 text-xs leading-6 text-[#91a09f]">
                  Choose a conversation or start a new one with a member of your
                  team. Messages stay inside the studio workspace.
                </p>
                {canSendMessages && (
                  <button
                    type="button"
                    onClick={() => {
                      setComposerMode("DIRECT");
                      setComposerOpen(true);
                    }}
                    className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#315f5a] px-5 text-xs font-semibold text-white hover:bg-[#274f4b]"
                  >
                    <Icon name="plus" className="h-4 w-4" /> Start a
                    conversation
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      </section>

      {composerOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-[#183c42]/30 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setComposerOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-chat-title"
            className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[26px] border border-[#e5ebe2] bg-white shadow-2xl sm:rounded-[26px]"
          >
            <header className="flex items-center justify-between border-b border-[#edf0e9] px-5 py-4">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#b08c5d]">
                  New conversation
                </p>
                <h2
                  id="new-chat-title"
                  className="mt-1 font-serif text-xl text-[#355666]"
                >
                  Message your team
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="grid h-9 w-9 place-items-center rounded-full bg-[#f5f7f2] text-[#718a82]"
                aria-label="Close"
              >
                <Icon name="x" />
              </button>
            </header>
            <div className="flex gap-2 border-b border-[#edf0e9] px-5 py-3">
              {" "}
              <button
                type="button"
                onClick={() => setComposerMode("DIRECT")}
                className={`rounded-full px-4 py-2 text-[11px] font-semibold ${composerMode === "DIRECT" ? "bg-[#eaf2ed] text-[#356b5b]" : "text-[#84958f] hover:bg-[#f7f9f5]"}`}
              >
                Direct message
              </button>
              {canCreateGroup && canSendMessages && (
                <button
                  type="button"
                  onClick={() => setComposerMode("GROUP")}
                  className={`rounded-full px-4 py-2 text-[11px] font-semibold ${composerMode === "GROUP" ? "bg-[#eaf2ed] text-[#356b5b]" : "text-[#84958f] hover:bg-[#f7f9f5]"}`}
                >
                  Group chat
                </button>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              {composerMode === "GROUP" && (
                <label className="mb-4 block">
                  <span className="mb-1.5 block text-[10px] font-semibold text-[#6f8880]">
                    Group name
                  </span>
                  <input
                    value={groupTitle}
                    onChange={(event) => setGroupTitle(event.target.value)}
                    maxLength={80}
                    placeholder="e.g. Studio Operations"
                    className="min-h-11 w-full rounded-xl border border-[#e3eae1] bg-[#fbfcf9] px-3 text-xs text-[#355666] outline-none focus:border-[#91b3a0]"
                  />
                </label>
              )}
              <label className="relative block">
                <span className="sr-only">Search active staff</span>
                <Icon
                  name="search"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9aaba5]"
                />
                <input
                  value={directorySearch}
                  onChange={(event) => setDirectorySearch(event.target.value)}
                  placeholder="Search active staff by name or email"
                  className="min-h-11 w-full rounded-xl border border-[#e3eae1] bg-[#fbfcf9] pl-9 pr-3 text-xs text-[#355666] outline-none focus:border-[#91b3a0]"
                />
              </label>
              {composerMode === "GROUP" && selectedMembers.length > 0 && (
                <p className="mt-3 text-[10px] text-[#6e8c7d]">
                  {selectedMembers.length} teammate
                  {selectedMembers.length === 1 ? "" : "s"} selected. You will
                  also be included.
                </p>
              )}
              <div className="mt-3 space-y-1">
                {directoryLoading ? (
                  <p className="py-8 text-center text-xs text-[#99a8a0]">
                    Searching staff…
                  </p>
                ) : directory.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#99a8a0]">
                    No active staff members found.
                  </p>
                ) : (
                  directory.map((person) => {
                    const selected = selectedMembers.includes(person.id);
                    return (
                      <button
                        key={person.id}
                        type="button"
                        onClick={() =>
                          composerMode === "DIRECT"
                            ? void startDirect(person)
                            : toggleMember(person)
                        }
                        disabled={creatingConversation}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition ${selected ? "bg-[#edf4ee]" : "hover:bg-[#f7f9f5]"}`}
                      >
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#e8f0eb] text-[10px] font-bold text-[#477768]">
                          {initials(person)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-semibold text-[#496762]">
                            {fullName(person)}
                          </span>
                          <span className="mt-0.5 block truncate text-[10px] text-[#9aa9a2]">
                            {person.roles?.join(" · ") || person.email}
                          </span>
                        </span>
                        {composerMode === "GROUP" && (
                          <span
                            className={`grid h-5 w-5 place-items-center rounded-md border ${selected ? "border-[#6e9c82] bg-[#6e9c82] text-white" : "border-[#d6e0d5] text-transparent"}`}
                          >
                            <Icon name="check" className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
            {composerMode === "GROUP" && (
              <footer className="border-t border-[#edf0e9] px-5 py-4">
                <button
                  type="button"
                  disabled={
                    creatingConversation ||
                    groupTitle.trim().length < 2 ||
                    selectedMembers.length < 1
                  }
                  onClick={() => void createGroup()}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#315f5a] text-xs font-semibold text-white hover:bg-[#274f4b] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Icon name="users" className="h-4 w-4" />
                  {creatingConversation
                    ? "Creating group…"
                    : "Create group conversation"}
                </button>
              </footer>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
