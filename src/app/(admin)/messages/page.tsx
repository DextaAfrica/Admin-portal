"use client";

import * as React from "react";
import {
  MessageSquare,
  Send,
  Hash,
  Lock,
  AlertTriangle,
  CheckCheck,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";

interface Channel {
  id: string;
  slug: string;
  name: string;
  type: string;
  department: string | null;
  description: string | null;
  unreadCount?: number;
  lastMessage?: {
    body: string;
    senderName: string;
    createdAt: string;
    priority: string;
  } | null;
}

interface Message {
  id: string;
  channelId: string;
  senderId: string;
  senderName: string;
  senderDepartment: string;
  senderRole: string;
  body: string;
  priority: string;
  readByIds: string;
  createdAt: string;
}

interface Colleague {
  id: string;
  fullName: string;
  department: string;
  jobTitle: string | null;
}

function formatDayDivider(isoDate: string): string {
  const date = new Date(isoDate);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export default function InternalMessagesPage() {
  const { error: toastError } = useToast();
  const [currentUserId, setCurrentUserId] = React.useState<string>("");
  const [channels, setChannels] = React.useState<Channel[]>([]);
  const [activeChannelId, setActiveChannelId] = React.useState<string | null>(null);
  const [messages, setMessages] = React.useState<Message[]>([]);
  const [colleagues, setColleagues] = React.useState<Colleague[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [messageText, setMessageText] = React.useState("");
  const [priority, setPriority] = React.useState<"NORMAL" | "URGENT">("NORMAL");
  const [isSending, setIsSending] = React.useState(false);
  const [selectedRecipientId, setSelectedRecipientId] = React.useState("");
  const [sidebarSearch, setSidebarSearch] = React.useState("");
  const [threadSearch, setThreadSearch] = React.useState("");
  const [isNewDmOpen, setIsNewDmOpen] = React.useState(false);
  const messagesEndRef = React.useRef<HTMLDivElement | null>(null);

  const loadMessages = React.useCallback(async (targetChannelId?: string | null) => {
    try {
      const q = targetChannelId ? `?channelId=${encodeURIComponent(targetChannelId)}` : "";
      const res = await fetch(`/api/messages${q}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data.currentUserId) setCurrentUserId(data.currentUserId);
      setChannels(data.channels || []);
      setActiveChannelId(data.activeChannelId || null);
      setMessages(data.messages || []);
      setColleagues(data.colleagues || []);
    } catch {
      // silent polling fallback
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlChannelId = params.get("channelId");
    loadMessages(urlChannelId || activeChannelId);
    const interval = setInterval(() => loadMessages(activeChannelId), 7000);
    return () => clearInterval(interval);
  }, [activeChannelId, loadMessages]);

  React.useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeChannelId]);

  const handleSelectChannel = async (id: string) => {
    setSelectedRecipientId("");
    setActiveChannelId(id);
    await loadMessages(id);
    fetch("/api/messages", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channelId: id }),
    }).catch(() => {});
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!messageText.trim()) return;
    if (!activeChannelId && !selectedRecipientId) return;

    setIsSending(true);
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId: selectedRecipientId ? undefined : activeChannelId,
          recipientUserId: selectedRecipientId || undefined,
          messageBody: messageText.trim(),
          priority,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send message");

      setMessageText("");
      setPriority("NORMAL");
      setSelectedRecipientId("");
      setIsNewDmOpen(false);
      await loadMessages(data.channel?.id || activeChannelId);
    } catch (err: any) {
      toastError(err.message || "Could not send message");
    } finally {
      setIsSending(false);
    }
  };

  const activeChannel = channels.find((c) => c.id === activeChannelId) || null;
  const selectedRecipient = colleagues.find((c) => c.id === selectedRecipientId) || null;

  const q = sidebarSearch.trim().toLowerCase();
  const groupChannels = channels.filter(
    (c) => c.type !== "DIRECT" && (!q || c.name.toLowerCase().includes(q) || (c.department || "").toLowerCase().includes(q))
  );
  const dmChannels = channels.filter(
    (c) => c.type === "DIRECT" && (!q || c.name.toLowerCase().includes(q))
  );
  const filteredColleagues = colleagues.filter(
    (c) =>
      !q ||
      c.fullName.toLowerCase().includes(q) ||
      c.department.toLowerCase().includes(q) ||
      (c.jobTitle || "").toLowerCase().includes(q)
  );

  const visibleMessages = threadSearch.trim()
    ? messages.filter(
        (m) =>
          m.body.toLowerCase().includes(threadSearch.trim().toLowerCase()) ||
          m.senderName.toLowerCase().includes(threadSearch.trim().toLowerCase())
      )
    : messages;

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-4">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-red-50 dark:bg-red-500/10 text-[#ED2618] flex items-center justify-center">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Internal Communications
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Department-isolated channels &amp; private 1-on-1 direct messages with read receipts.
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setIsNewDmOpen((prev) => !prev)}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            New Direct Message
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadMessages(activeChannelId)}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Split-Pane Communication Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-3xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#0D1017] overflow-hidden shadow-sm h-[calc(100vh-11rem)] min-h-[580px]">
        {/* Left Sidebar Rail */}
        <div className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-white/[0.08] flex flex-col bg-slate-50/50 dark:bg-[#0A0C12] overflow-hidden">
          <div className="p-3.5 border-b border-slate-200/70 dark:border-white/[0.06]">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder="Filter channels & people..."
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121622] pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#ED2618]"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-5">
            {/* Group & Department Channels */}
            <div>
              <div className="flex items-center justify-between px-2 mb-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Authorized Channels
                </span>
                <span className="text-[10px] text-slate-400">{groupChannels.length}</span>
              </div>
              <div className="space-y-1">
                {groupChannels.map((ch) => {
                  const isActive = activeChannelId === ch.id && !selectedRecipientId;
                  const isPrivate = ch.slug !== "general";
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => handleSelectChannel(ch.id)}
                      className={`w-full flex items-start gap-2.5 px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer ${
                        isActive
                          ? "bg-red-50 dark:bg-red-500/15 text-[#ED2618]"
                          : "text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-white/[0.04]"
                      }`}
                    >
                      {isPrivate ? (
                        <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-80" />
                      ) : (
                        <Hash className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-80" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold truncate">{ch.name}</span>
                          {Number(ch.unreadCount || 0) > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#ED2618] text-white text-[10px] font-bold tabular-nums">
                              {ch.unreadCount}
                            </span>
                          )}
                        </div>
                        {ch.lastMessage ? (
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            {ch.lastMessage.senderName.split(" ")[0]}: {ch.lastMessage.body}
                          </p>
                        ) : (
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            {ch.department === "ALL" ? "Company-wide" : `${ch.department} Private`}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Direct Messages */}
            <div>
              <div className="flex items-center justify-between px-2 mb-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Direct Messages
                </span>
                <button
                  type="button"
                  onClick={() => setIsNewDmOpen(true)}
                  className="text-[11px] font-bold text-[#ED2618] hover:underline cursor-pointer"
                >
                  + New
                </button>
              </div>
              {dmChannels.length === 0 ? (
                <p className="px-2 text-[11px] text-slate-400">
                  No direct threads yet. Click + New to message a colleague.
                </p>
              ) : (
                <div className="space-y-1">
                  {dmChannels.map((ch) => {
                    const isActive = activeChannelId === ch.id && !selectedRecipientId;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => handleSelectChannel(ch.id)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-xs transition-all cursor-pointer ${
                          isActive
                            ? "bg-red-50 dark:bg-red-500/15 text-[#ED2618] font-bold"
                            : "text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-white/[0.04]"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">{ch.name}</p>
                          {ch.lastMessage && (
                            <p className="text-[11px] text-slate-400 truncate">
                              {ch.lastMessage.body}
                            </p>
                          )}
                        </div>
                        {Number(ch.unreadCount || 0) > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#ED2618] text-white text-[10px] font-bold">
                            {ch.unreadCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="p-3 border-t border-slate-200/70 dark:border-white/[0.06] text-[11px] text-slate-400 flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span>Strictly scoped to your role &amp; department</span>
          </div>
        </div>

        {/* Center Live Conversation Pane */}
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col overflow-hidden">
          {/* Conversation Header */}
          <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#0D1017]">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {selectedRecipient
                    ? `Direct Message with ${selectedRecipient.fullName}`
                    : activeChannel?.name || "Select a Channel"}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                  {selectedRecipient
                    ? selectedRecipient.department
                    : activeChannel?.type === "DIRECT"
                    ? "Private 1-on-1"
                    : activeChannel?.slug === "general"
                    ? "Company-Wide"
                    : `${activeChannel?.department || "Department"} Only`}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">
                {selectedRecipient
                  ? `${selectedRecipient.jobTitle || "Team Member"} • Private encrypted direct thread`
                  : activeChannel?.description || "Isolated enterprise correspondence"}
              </p>
            </div>

            {!selectedRecipient && (
              <div className="relative w-48 sm:w-56">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={threadSearch}
                  onChange={(e) => setThreadSearch(e.target.value)}
                  placeholder="Search in thread..."
                  className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121622] pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#ED2618]"
                />
              </div>
            )}
          </div>

          {/* Quick New DM Colleague Picker Drawer */}
          {isNewDmOpen && (
            <div className="p-4 border-b border-slate-200/80 dark:border-white/[0.08] bg-slate-50/80 dark:bg-white/[0.02] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#ED2618]" />
                  Select a colleague to start a private 1-on-1 message
                </span>
                <button
                  type="button"
                  onClick={() => setIsNewDmOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-40 overflow-y-auto">
                {filteredColleagues.map((col) => (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => {
                      setSelectedRecipientId(col.id);
                      setIsNewDmOpen(false);
                    }}
                    className={`p-2.5 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                      selectedRecipientId === col.id
                        ? "border-[#ED2618] bg-red-50/50 dark:bg-red-500/10"
                        : "border-slate-200 dark:border-white/10 bg-white dark:bg-[#121622] hover:border-[#ED2618]"
                    }`}
                  >
                    <p className="font-bold text-slate-900 dark:text-white truncate">{col.fullName}</p>
                    <p className="text-[10px] text-slate-400 truncate">
                      {col.department} {col.jobTitle ? `• ${col.jobTitle}` : ""}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Messages Stream */}
          <div className="flex-1 p-5 space-y-3 overflow-y-auto">
            {selectedRecipient ? (
              <div className="py-16 text-center space-y-2">
                <div className="mx-auto h-12 w-12 rounded-2xl bg-red-50 dark:bg-red-500/10 text-[#ED2618] flex items-center justify-center font-bold text-base">
                  {selectedRecipient.fullName.charAt(0)}
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Private thread with {selectedRecipient.fullName}
                </h3>
                <p className="text-xs text-slate-400 max-w-sm mx-auto">
                  Only you and {selectedRecipient.fullName} can view messages sent in this direct thread.
                </p>
              </div>
            ) : isLoading ? (
              <div className="py-16 text-center text-xs text-slate-400">Loading messages...</div>
            ) : visibleMessages.length === 0 ? (
              <div className="py-16 text-center text-xs text-slate-400">
                No messages in this channel yet. Start the conversation below.
              </div>
            ) : (
              visibleMessages.map((m, idx) => {
                const isMine = currentUserId && m.senderId === currentUserId;
                const prev = idx > 0 ? visibleMessages[idx - 1] : null;
                const showDateDivider =
                  !prev ||
                  new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();

                let readCount = 1;
                try {
                  readCount = JSON.parse(m.readByIds || "[]").length;
                } catch {}

                return (
                  <React.Fragment key={m.id}>
                    {showDateDivider && (
                      <div className="flex items-center gap-3 py-2">
                        <div className="h-px flex-1 bg-slate-200/80 dark:bg-white/[0.08]" />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {formatDayDivider(m.createdAt)}
                        </span>
                        <div className="h-px flex-1 bg-slate-200/80 dark:bg-white/[0.08]" />
                      </div>
                    )}
                    <div
                      className={`p-3.5 rounded-2xl border transition-colors ${
                        m.priority === "URGENT"
                          ? "bg-red-500/[0.05] border-red-500/30"
                          : isMine
                          ? "bg-red-50/40 dark:bg-red-500/[0.06] border-red-200/60 dark:border-red-500/20"
                          : "bg-slate-50/80 dark:bg-white/[0.02] border-slate-200/70 dark:border-white/[0.06]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="h-6 w-6 rounded-lg bg-slate-200 dark:bg-white/10 flex items-center justify-center text-[10px] font-bold text-slate-700 dark:text-white shrink-0">
                            {m.senderName.charAt(0)}
                          </div>
                          <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {isMine ? `${m.senderName} (You)` : m.senderName}
                          </span>
                          <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                            {m.senderDepartment}
                          </span>
                          {m.priority === "URGENT" && (
                            <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-red-500/15 text-[#ED2618] flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" /> URGENT
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-slate-400 font-mono shrink-0">
                          <span>
                            {new Date(m.createdAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                          <span className="flex items-center gap-0.5 text-emerald-500" title="Read receipts">
                            <CheckCheck className="w-3 h-3" /> {readCount}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap pl-8">
                        {m.body}
                      </p>
                    </div>
                  </React.Fragment>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Sticky Composer */}
          <form
            onSubmit={handleSendMessage}
            className="p-4 border-t border-slate-200/80 dark:border-white/[0.08] bg-slate-50/50 dark:bg-[#0A0C12] space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121622] p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setPriority("NORMAL")}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                    priority === "NORMAL"
                      ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                      : "text-slate-500"
                  }`}
                >
                  Normal
                </button>
                <button
                  type="button"
                  onClick={() => setPriority("URGENT")}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer flex items-center gap-1 ${
                    priority === "URGENT"
                      ? "bg-[#ED2618] text-white"
                      : "text-slate-500"
                  }`}
                >
                  <AlertTriangle className="w-3 h-3" />
                  Urgent
                </button>
              </div>
              <span className="text-[11px] text-slate-400">
                Press Enter to send &bull; Shift+Enter for new line
              </span>
            </div>

            <div className="flex items-end gap-2.5">
              <textarea
                rows={2}
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                placeholder={
                  selectedRecipient
                    ? `Message ${selectedRecipient.fullName}...`
                    : `Message ${activeChannel?.name || "team"}...`
                }
                className="flex-1 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121622] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#ED2618] resize-none"
              />
              <Button
                type="submit"
                disabled={isSending || !messageText.trim()}
                className="bg-[#ED2618] hover:bg-[#d01f12] text-white text-xs font-bold px-4 h-10"
              >
                <Send className="w-3.5 h-3.5 mr-1.5" />
                {isSending ? "Sending..." : "Send"}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
