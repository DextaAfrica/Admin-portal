"use client";

import * as React from "react";
import {
  Send,
  Hash,
  Lock,
  AlertTriangle,
  CheckCheck,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Smile,
  Reply,
  Pin,
  Trash2,
  X,
  Bot,
  MessageSquare,
  Mic,
  Square,
  Video,
  Phone,
  ExternalLink,
  Download,
  ShieldCheck,
  Pencil,
  Copy,
  Star,
  Forward,
  ArrowLeft,
  ChevronDown,
  Paperclip,
  FileText,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";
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
  employeeNumber?: string | null;
}

interface ChannelMeta {
  pinnedMessageId?: string | null;
  reactions?: Record<string, Record<string, string[]>>;
  replies?: Record<string, { id: string; senderName: string; body: string }>;
  attachments?: Record<
    string,
    {
      type: "VOICE" | "VIDEO" | "FILE" | "MEETING";
      url: string;
      durationSec?: number;
      fileName?: string;
      roomId?: string;
      title?: string;
      callMode?: "VIDEO" | "AUDIO";
    }
  >;
  edited?: Record<string, string>;
  starred?: Record<string, string[]>;
  typing?: Record<string, { name: string; at: number }>;
}

const QUICK_REACTIONS = ["👍", "❤️", "🔥", "🎉", "✅", "😂"];
const COMPOSER_EMOJIS = ["😊", "👍", "❤️", "🔥", "🎉", "✅", "🙏", "👏", "🚀", "📅", "💼", "⚡"];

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

function formatShortTime(isoDate: string): string {
  return new Date(isoDate).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

export default function InternalMessagesPage() {
  const router = useRouter();
  const { error: toastError, success: toastSuccess } = useToast();
  const [currentUserId, setCurrentUserId] = React.useState<string>("");
  const [channels, setChannels] = React.useState<Channel[]>([]);
  const [activeChannelId, setActiveChannelId] = React.useState<string | null>(null);
  const [messages, setMessages] = React.useState<Message[]>([]);
  const [channelMeta, setChannelMeta] = React.useState<ChannelMeta | null>(null);
  const [colleagues, setColleagues] = React.useState<Colleague[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);

  const [messageText, setMessageText] = React.useState("");
  const [priority, setPriority] = React.useState<"NORMAL" | "URGENT">("NORMAL");
  const [isSending, setIsSending] = React.useState(false);
  const [selectedRecipientId, setSelectedRecipientId] = React.useState("");

  const [sidebarSearch, setSidebarSearch] = React.useState("");
  const [threadSearchOpen, setThreadSearchOpen] = React.useState(false);
  const [threadSearch, setThreadSearch] = React.useState("");
  const [isNewDmOpen, setIsNewDmOpen] = React.useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = React.useState(false);
  const [replyTarget, setReplyTarget] = React.useState<Message | null>(null);
  const [editTarget, setEditTarget] = React.useState<Message | null>(null);
  const [forwardTarget, setForwardTarget] = React.useState<Message | null>(null);
  const [showStarredOnly, setShowStarredOnly] = React.useState(false);
  const [mobileView, setMobileView] = React.useState<"list" | "chat">("list");
  const [openMenuMsgId, setOpenMenuMsgId] = React.useState<string | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = React.useState<string | null>(null);
  const [uploadingFile, setUploadingFile] = React.useState(false);

  const fileAttachInputRef = React.useRef<HTMLInputElement | null>(null);

  // Schedule / Start Video Meeting Modal State
  const [meetingModalOpen, setMeetingModalOpen] = React.useState(false);
  const [meetingForm, setMeetingForm] = React.useState({
    title: "",
    agenda: "",
    callMode: "VIDEO" as "VIDEO" | "AUDIO",
    invitedUserIds: [] as string[],
  });
  const [startingMeeting, setStartingMeeting] = React.useState(false);

  // Voice Note Recorder State
  const [isRecording, setIsRecording] = React.useState(false);
  const [recordingSec, setRecordingSec] = React.useState(0);
  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const audioChunksRef = React.useRef<Blob[]>([]);
  const recordTimerRef = React.useRef<NodeJS.Timeout | null>(null);

  const messagesEndRef = React.useRef<HTMLDivElement | null>(null);
  const lastTypingPingRef = React.useRef<number>(0);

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
      setChannelMeta(data.channelMeta || null);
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
    const interval = setInterval(() => loadMessages(activeChannelId), 3500);
    return () => clearInterval(interval);
  }, [activeChannelId, loadMessages]);

  React.useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeChannelId]);

  React.useEffect(() => {
    const closeMenu = () => setOpenMenuMsgId(null);
    window.addEventListener("click", closeMenu);
    return () => window.removeEventListener("click", closeMenu);
  }, []);

  const scrollToMessage = (msgId: string) => {
    const el = document.getElementById(`chat-msg-${msgId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMsgId(msgId);
    setTimeout(() => setHighlightedMsgId(null), 1800);
  };

  const handleFileAttachment = async (file: File | undefined) => {
    if (!file || !activeChannelId) return;
    setUploadingFile(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("channelId", activeChannelId);
      const upRes = await fetch("/api/messages/media", { method: "POST", body: fd });
      const upData = await upRes.json();
      if (!upRes.ok) throw new Error(upData.error || "Upload failed");

      const isImage = (file.type || "").startsWith("image/");
      const sendRes = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId: activeChannelId,
          messageBody: file.name,
          attachment: {
            type: isImage ? "VIDEO" : "FILE",
            url: upData.url,
            fileName: file.name,
          },
        }),
      });
      if (!sendRes.ok) throw new Error("Could not send attachment");
      await loadMessages(activeChannelId);
    } catch (err: any) {
      toastError("Attachment Failed", err.message);
    } finally {
      setUploadingFile(false);
    }
  };

  const handleSelectChannel = async (id: string) => {
    setSelectedRecipientId("");
    setReplyTarget(null);
    setEditTarget(null);
    setShowStarredOnly(false);
    setMobileView("chat");
    setActiveChannelId(id);
    await loadMessages(id);
    fetch("/api/messages", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channelId: id }),
    }).catch(() => {});
  };

  const pingTyping = (channelId: string | null) => {
    if (!channelId || selectedRecipientId) return;
    const now = Date.now();
    if (now - lastTypingPingRef.current < 3000) return;
    lastTypingPingRef.current = now;
    fetch("/api/messages", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channelId, action: "typing" }),
    }).catch(() => {});
  };

  const handleSendMessage = async (e?: React.FormEvent, overrideText?: string) => {
    if (e) e.preventDefault();
    const textToSend = (overrideText ?? messageText).trim();
    if (!textToSend) return;
    if (!activeChannelId && !selectedRecipientId) return;

    setIsSending(true);
    setShowEmojiPicker(false);
    try {
      if (editTarget && activeChannelId) {
        const res = await fetch("/api/messages", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            channelId: activeChannelId,
            action: "edit",
            messageId: editTarget.id,
            messageBody: textToSend,
          }),
        });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error || "Could not edit message");
        setMessages((prev) =>
          prev.map((m) => (m.id === editTarget.id ? { ...m, body: textToSend } : m))
        );
        if (d.channelMeta) setChannelMeta(d.channelMeta);
        setMessageText("");
        setEditTarget(null);
        toastSuccess("Updated", "Message edited.");
        return;
      }

      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId: selectedRecipientId ? undefined : activeChannelId,
          recipientUserId: selectedRecipientId || undefined,
          messageBody: textToSend,
          priority,
          replyTo: replyTarget
            ? {
                id: replyTarget.id,
                senderName: replyTarget.senderName,
                body: replyTarget.body,
              }
            : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send message");

      if (!overrideText) setMessageText("");
      setPriority("NORMAL");
      setReplyTarget(null);
      setSelectedRecipientId("");
      setIsNewDmOpen(false);

      const targetId = data.channel?.id || activeChannelId;
      setActiveChannelId(targetId);
      await loadMessages(targetId);
    } catch (err: any) {
      toastError("Message Failed", err.message || "Could not send message.");
    } finally {
      setIsSending(false);
    }
  };

  const handleReact = async (messageId: string, emoji: string) => {
    if (!activeChannelId) return;
    const res = await fetch("/api/messages", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channelId: activeChannelId, action: "react", messageId, emoji }),
    });
    if (res.ok) {
      const d = await res.json();
      if (d.channelMeta) setChannelMeta(d.channelMeta);
    }
  };

  const handlePin = async (messageId: string) => {
    if (!activeChannelId) return;
    const res = await fetch("/api/messages", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channelId: activeChannelId, action: "pin", messageId }),
    });
    if (res.ok) {
      const d = await res.json();
      if (d.channelMeta) setChannelMeta(d.channelMeta);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    const res = await fetch(`/api/messages?messageId=${encodeURIComponent(messageId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    }
  };

  const handleStarMessage = async (messageId: string) => {
    if (!activeChannelId) return;
    const res = await fetch("/api/messages", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channelId: activeChannelId, action: "star", messageId }),
    });
    if (res.ok) {
      const d = await res.json();
      if (d.channelMeta) setChannelMeta(d.channelMeta);
    }
  };

  const handleCopyMessage = (text: string) => {
    navigator.clipboard?.writeText(text);
    toastSuccess("Copied", "Message copied to clipboard.");
  };

  const handleForwardTo = async (target: { channelId?: string; recipientUserId?: string; label: string }) => {
    if (!forwardTarget) return;
    const res = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channelId: target.channelId,
        recipientUserId: target.recipientUserId,
        messageBody: `↪ Forwarded from ${forwardTarget.senderName}:\n${forwardTarget.body}`,
      }),
    });
    if (res.ok) {
      toastSuccess("Forwarded", `Sent to ${target.label}.`);
      setForwardTarget(null);
    } else {
      toastError("Forward Failed", "Could not forward message.");
    }
  };

  const openMeetingModal = (callMode: "VIDEO" | "AUDIO") => {
    setMeetingForm({
      title: `${activeChannel?.name || "Dexta Team"} ${callMode === "VIDEO" ? "Video Meeting" : "Voice Call"}`,
      agenda: "",
      callMode,
      invitedUserIds: colleagues.map((c) => c.id),
    });
    setMeetingModalOpen(true);
  };

  const handleStartMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChannelId) return;
    setStartingMeeting(true);
    try {
      const res = await fetch("/api/messages/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId: activeChannelId,
          callMode: meetingForm.callMode,
          title: meetingForm.title,
          agenda: meetingForm.agenda,
          invitedUserIds: meetingForm.invitedUserIds,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Could not start meeting");
      toastSuccess(
        "Meeting Started & Staff Notified",
        `Notified ${d.notifiedCount || 0} invited staff member(s). Opening meeting room...`
      );
      setMeetingModalOpen(false);
      router.push(d.joinUrl);
    } catch (err: any) {
      toastError("Meeting Error", err.message);
    } finally {
      setStartingMeeting(false);
    }
  };

  const startVoiceRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordingSec(0);
      recordTimerRef.current = setInterval(() => setRecordingSec((s) => s + 1), 1000);
    } catch {
      toastError("Microphone Blocked", "Allow microphone access in your browser to record voice notes.");
    }
  };

  const cancelVoiceRecording = () => {
    if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    mediaRecorderRef.current?.stream.getTracks().forEach((t) => t.stop());
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordingSec(0);
  };

  const sendVoiceNote = async () => {
    const rec = mediaRecorderRef.current;
    if (!rec || !activeChannelId) return;
    const duration = recordingSec;
    if (recordTimerRef.current) clearInterval(recordTimerRef.current);

    rec.onstop = async () => {
      rec.stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(audioChunksRef.current, { type: rec.mimeType || "audio/webm" });
      setIsRecording(false);
      setRecordingSec(0);
      setIsSending(true);
      try {
        const fd = new FormData();
        fd.append("file", blob, `voice-note-${Date.now()}.webm`);
        fd.append("channelId", activeChannelId);
        const upRes = await fetch("/api/messages/media", { method: "POST", body: fd });
        const upData = await upRes.json();
        if (!upRes.ok) throw new Error(upData.error || "Voice upload failed");

        const sendRes = await fetch("/api/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            channelId: activeChannelId,
            messageBody: `Voice Note (${duration}s)`,
            attachment: {
              type: "VOICE",
              url: upData.url,
              durationSec: duration,
            },
          }),
        });
        if (!sendRes.ok) throw new Error("Could not send voice note");
        await loadMessages(activeChannelId);
      } catch (err: any) {
        toastError("Voice Note Failed", err.message);
      } finally {
        setIsSending(false);
      }
    };
    rec.stop();
  };

  const botChannel = channels.find((c) => c.slug.startsWith("bot-")) || null;
  const teamChannels = channels.filter(
    (c) =>
      c.type !== "DIRECT" &&
      (!sidebarSearch.trim() ||
        c.name.toLowerCase().includes(sidebarSearch.toLowerCase()) ||
        (c.department || "").toLowerCase().includes(sidebarSearch.toLowerCase()))
  );
  const dmChannels = channels.filter(
    (c) =>
      c.type === "DIRECT" &&
      !c.slug.startsWith("bot-") &&
      (!sidebarSearch.trim() || c.name.toLowerCase().includes(sidebarSearch.toLowerCase()))
  );

  const activeChannel = channels.find((c) => c.id === activeChannelId) || null;
  const isBotActive = Boolean(activeChannel?.slug?.startsWith("bot-"));
  const selectedColleague = colleagues.find((c) => c.id === selectedRecipientId) || null;

  const starredIds = React.useMemo(
    () => new Set(channelMeta?.starred?.[currentUserId] || []),
    [channelMeta?.starred, currentUserId]
  );

  const visibleMessages = React.useMemo(() => {
    let list = messages;
    if (showStarredOnly) {
      list = list.filter((m) => starredIds.has(m.id));
    }
    if (threadSearch.trim()) {
      const q = threadSearch.toLowerCase();
      list = list.filter(
        (m) => m.body.toLowerCase().includes(q) || m.senderName.toLowerCase().includes(q)
      );
    }
    return list;
  }, [messages, threadSearch, showStarredOnly, starredIds]);

  const pinnedMessage = React.useMemo(() => {
    if (!channelMeta?.pinnedMessageId) return null;
    return messages.find((m) => m.id === channelMeta.pinnedMessageId) || null;
  }, [messages, channelMeta?.pinnedMessageId]);

  const typingNames = React.useMemo(() => {
    if (!channelMeta?.typing) return [];
    return Object.entries(channelMeta.typing)
      .filter(([uid]) => uid !== currentUserId)
      .map(([, info]) => info.name.split(" ")[0]);
  }, [channelMeta?.typing, currentUserId]);

  return (
    <div className="h-[calc(100vh-7.5rem)] min-h-[580px] flex rounded-3xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#111b21] shadow-sm overflow-hidden">
      {/* LEFT SIDEBAR: CHATS, DEXTA AI & DIRECT MESSAGES */}
      <aside
        className={`${
          mobileView === "chat" ? "hidden md:flex" : "flex"
        } w-full md:w-80 shrink-0 border-r border-slate-200/80 dark:border-white/10 flex-col bg-white dark:bg-[#111b21]`}
      >
        <div className="p-4 border-b border-slate-100 dark:border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-xl bg-[#ED2618] text-white flex items-center justify-center">
                <MessageSquare className="h-4 w-4" />
              </div>
              <div>
                <h1 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Dexta Messenger
                </h1>
                <p className="text-[10px] text-emerald-600 font-bold">● Live Encrypted Sync</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsNewDmOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 dark:bg-white dark:text-slate-900 text-white px-2.5 py-1.5 text-[11px] font-bold cursor-pointer"
              title="Start Direct Message"
            >
              <Plus className="h-3.5 w-3.5" /> New Chat
            </button>
          </div>

          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
              placeholder="Search channels or colleagues..."
              className="w-full rounded-xl bg-slate-100 dark:bg-[#202c33] pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ED2618]/40"
            />
          </div>
        </div>

        {/* New Direct Message Picker */}
        {isNewDmOpen && (
          <div className="p-3 border-b border-slate-100 dark:border-white/10 bg-slate-50 dark:bg-[#182229] space-y-2 max-h-56 overflow-y-auto">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
              <span>MESSAGE A COLLEAGUE</span>
              <button type="button" onClick={() => setIsNewDmOpen(false)} className="cursor-pointer">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {colleagues.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">No other active staff accounts found.</p>
            ) : (
              colleagues.map((col) => (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => {
                    setSelectedRecipientId(col.id);
                    setIsNewDmOpen(false);
                    setMobileView("chat");
                  }}
                  className="w-full flex items-center gap-2.5 rounded-xl p-2 hover:bg-white dark:hover:bg-[#202c33] text-left cursor-pointer"
                >
                  <div className="h-8 w-8 rounded-full bg-red-500/15 text-[#ED2618] flex items-center justify-center text-xs font-extrabold shrink-0">
                    {getInitials(col.fullName)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {col.fullName}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">
                      {col.jobTitle || col.department} • {col.department}
                      {col.employeeNumber ? ` • ${col.employeeNumber}` : ""}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-2 space-y-4">
          {/* Pinned Dexta AI Assistant Bot */}
          {botChannel && (
            <div className="space-y-1">
              <p className="px-2.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-600">
                Smart Assistant Bot
              </p>
              <button
                type="button"
                onClick={() => handleSelectChannel(botChannel.id)}
                className={`w-full flex items-center gap-3 rounded-2xl p-2.5 text-left transition cursor-pointer ${
                  activeChannelId === botChannel.id && !selectedRecipientId
                    ? "bg-emerald-500/15 border border-emerald-500/30"
                    : "hover:bg-slate-100 dark:hover:bg-[#202c33]"
                }`}
              >
                <div className="relative h-10 w-10 rounded-full bg-gradient-to-br from-emerald-500 to-teal-700 text-white flex items-center justify-center shrink-0">
                  <Bot className="h-5 w-5" />
                  <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-white dark:ring-[#111b21]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      Dexta AI Assistant
                    </p>
                    <Sparkles className="h-3 w-3 text-emerald-500 shrink-0" />
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">
                    Ask about payroll, leave, vault &amp; memos
                  </p>
                </div>
              </button>
            </div>
          )}

          {/* Authorized Channels */}
          <div className="space-y-1">
            <p className="px-2.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Team Channels ({teamChannels.length})
            </p>
            {teamChannels.map((ch) => {
              const isActive = activeChannelId === ch.id && !selectedRecipientId;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => handleSelectChannel(ch.id)}
                  className={`w-full flex items-center gap-3 rounded-2xl p-2.5 text-left transition cursor-pointer ${
                    isActive
                      ? "bg-[#ED2618]/10 border border-[#ED2618]/25"
                      : "hover:bg-slate-100 dark:hover:bg-[#202c33]"
                  }`}
                >
                  <div
                    className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 ${
                      isActive
                        ? "bg-[#ED2618] text-white"
                        : "bg-slate-100 dark:bg-[#202c33] text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {ch.slug === "general" ? <Hash className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {ch.name}
                      </p>
                      {ch.lastMessage && (
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatShortTime(ch.lastMessage.createdAt)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1 mt-0.5">
                      <p className="text-[11px] text-slate-500 truncate">
                        {ch.lastMessage
                          ? `${ch.lastMessage.senderName.split(" ")[0]}: ${ch.lastMessage.body}`
                          : ch.description || "No messages yet"}
                      </p>
                      {(ch.unreadCount || 0) > 0 && (
                        <span className="h-4 min-w-4 px-1 rounded-full bg-[#ED2618] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                          {ch.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Direct Messages */}
          <div className="space-y-1">
            <p className="px-2.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Direct Messages ({dmChannels.length})
            </p>
            {dmChannels.length === 0 ? (
              <p className="px-2.5 py-2 text-[11px] text-slate-400">
                Click <strong>+ New Chat</strong> above to message any colleague privately.
              </p>
            ) : (
              dmChannels.map((dm) => {
                const isActive = activeChannelId === dm.id && !selectedRecipientId;
                return (
                  <button
                    key={dm.id}
                    type="button"
                    onClick={() => handleSelectChannel(dm.id)}
                    className={`w-full flex items-center gap-3 rounded-2xl p-2.5 text-left transition cursor-pointer ${
                      isActive
                        ? "bg-[#ED2618]/10 border border-[#ED2618]/25"
                        : "hover:bg-slate-100 dark:hover:bg-[#202c33]"
                    }`}
                  >
                    <div className="h-10 w-10 rounded-full bg-slate-200 dark:bg-[#202c33] text-slate-800 dark:text-white flex items-center justify-center text-xs font-extrabold shrink-0">
                      {getInitials(dm.name.replace("↔", ""))}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {dm.name}
                        </p>
                        {(dm.unreadCount || 0) > 0 && (
                          <span className="h-4 min-w-4 px-1 rounded-full bg-[#ED2618] text-white text-[10px] font-bold flex items-center justify-center">
                            {dm.unreadCount}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        {dm.lastMessage ? dm.lastMessage.body : "Private encrypted thread"}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </aside>

      {/* RIGHT PANE: WHATSAPP-STYLE CHAT WINDOW */}
      <section
        className={`${
          mobileView === "list" ? "hidden md:flex" : "flex"
        } flex-1 flex-col min-w-0 bg-[#efeae2] dark:bg-[#0b141a]`}
      >
        {/* Chat Header */}
        <header className="px-3 sm:px-5 py-3.5 bg-white dark:bg-[#202c33] border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileView("list")}
              className="md:hidden p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-200 cursor-pointer"
              title="Back to chats"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div
              className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 text-white ${
                isBotActive ? "bg-emerald-600" : "bg-[#ED2618]"
              }`}
            >
              {isBotActive ? (
                <Bot className="h-5 w-5" />
              ) : selectedColleague ? (
                <span className="text-xs font-extrabold">{getInitials(selectedColleague.fullName)}</span>
              ) : activeChannel?.slug === "general" ? (
                <Hash className="h-4 w-4" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                {selectedColleague
                  ? `New Direct Message → ${selectedColleague.fullName}`
                  : activeChannel?.name || "Select a conversation"}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-300 truncate">
                {typingNames.length > 0 ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                    {typingNames.join(", ")} {typingNames.length === 1 ? "is" : "are"} typing...
                  </span>
                ) : selectedColleague ? (
                  `${selectedColleague.jobTitle || selectedColleague.department} • Private End-to-End`
                ) : (
                  activeChannel?.description || "Role-scoped encrypted channel"
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="hidden xl:inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
              <ShieldCheck className="h-3 w-3" /> AES-256 E2E
            </span>
            {activeChannelId && (
              <>
                <button
                  type="button"
                  onClick={() => setShowStarredOnly((v) => !v)}
                  className={`p-2 rounded-xl cursor-pointer ${
                    showStarredOnly
                      ? "bg-amber-500/15 text-amber-600"
                      : "hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300"
                  }`}
                  title="Filter Starred Messages"
                >
                  <Star className="h-4 w-4" />
                </button>
                <a
                  href={`/api/messages/backup?channelId=${encodeURIComponent(activeChannelId)}`}
                  className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300"
                  title="Download Encrypted Chat Backup (.dextabak)"
                >
                  <Download className="h-4 w-4" />
                </a>
              </>
            )}
            {activeChannelId && !isBotActive && !selectedColleague && (
              <>
                <button
                  type="button"
                  onClick={() => openMeetingModal("AUDIO")}
                  className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 cursor-pointer"
                  title="Start Voice Call"
                >
                  <Phone className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => openMeetingModal("VIDEO")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  title="Start Video Meeting & Invite Staff"
                >
                  <Video className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Video Meeting</span>
                </button>
              </>
            )}
            {threadSearchOpen && (
              <input
                type="text"
                value={threadSearch}
                onChange={(e) => setThreadSearch(e.target.value)}
                placeholder="Search in chat..."
                className="w-44 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#111b21] px-3 py-1.5 text-xs focus:outline-none"
              />
            )}
            <button
              type="button"
              onClick={() => {
                setThreadSearchOpen((v) => !v);
                setThreadSearch("");
              }}
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 cursor-pointer"
              title="Search messages"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => loadMessages(activeChannelId)}
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </header>

        {/* Pinned Message Banner */}
        {pinnedMessage && (
          <div className="px-5 py-2 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200/70 dark:border-amber-500/20 flex items-center justify-between gap-3 text-xs">
            <button
              type="button"
              onClick={() => scrollToMessage(pinnedMessage.id)}
              className="flex items-center gap-2 min-w-0 text-left cursor-pointer hover:underline"
            >
              <Pin className="h-3.5 w-3.5 text-amber-600 shrink-0" />
              <span className="font-bold text-amber-900 dark:text-amber-200 truncate">
                Pinned ({pinnedMessage.senderName}): {pinnedMessage.body}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handlePin(pinnedMessage.id)}
              className="text-[11px] font-bold text-amber-700 hover:underline shrink-0 cursor-pointer"
            >
              Unpin
            </button>
          </div>
        )}

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-2">
          {selectedColleague ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400">
              <p className="font-bold text-slate-800 dark:text-white text-sm">
                Start a private chat with {selectedColleague.fullName}
              </p>
              <p className="mt-1">Type your message below to open an encrypted 1-on-1 thread.</p>
            </div>
          ) : visibleMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
              {isBotActive ? (
                <>
                  <Bot className="h-10 w-10 text-emerald-600" />
                  <p className="font-bold text-slate-800 dark:text-white text-sm">
                    Ask Dexta AI Assistant anything
                  </p>
                  <p className="max-w-sm">
                    Check your leave balance, payroll schedule status, biometric scanner setup, or draft an announcement in seconds.
                  </p>
                </>
              ) : (
                <p>No messages in this channel yet. Say hello below!</p>
              )}
            </div>
          ) : (
            visibleMessages.map((m, idx) => {
              const isMine = m.senderId === currentUserId;
              const isBotMsg = m.senderId === "dexta-ai-assistant";
              const prev = idx > 0 ? visibleMessages[idx - 1] : null;
              const showDay =
                !prev ||
                new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();

              let readIds: string[] = [];
              try {
                readIds = JSON.parse(m.readByIds || "[]");
              } catch {}
              const isReadByOthers = readIds.some((id) => id !== currentUserId);
              const quote = channelMeta?.replies?.[m.id];
              const msgReactions = channelMeta?.reactions?.[m.id] || {};
              const attachment = channelMeta?.attachments?.[m.id];

              return (
                <React.Fragment key={m.id}>
                  {showDay && (
                    <div className="flex justify-center my-3">
                      <span className="rounded-full bg-white/90 dark:bg-[#182229] px-3 py-1 text-[10px] font-bold text-slate-600 dark:text-slate-300 shadow-xs">
                        {formatDayDivider(m.createdAt)}
                      </span>
                    </div>
                  )}

                  <div
                    id={`chat-msg-${m.id}`}
                    className={`group flex flex-col transition-colors ${isMine ? "items-end" : "items-start"} ${
                      highlightedMsgId === m.id ? "bg-amber-400/20 rounded-xl p-1" : ""
                    }`}
                  >
                    <div
                      onDoubleClick={() => {
                        setEditTarget(null);
                        setReplyTarget(m);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setOpenMenuMsgId((prev) => (prev === m.id ? null : m.id));
                      }}
                      className={`relative max-w-[85%] sm:max-w-[68%] rounded-2xl px-3.5 py-2.5 pr-8 shadow-xs text-[13px] leading-relaxed ${
                        isMine
                          ? "bg-[#d9fdd3] dark:bg-[#005c4b] text-slate-900 dark:text-white rounded-tr-xs"
                          : isBotMsg
                            ? "bg-white dark:bg-[#202c33] border border-emerald-500/30 text-slate-900 dark:text-white rounded-tl-xs"
                            : "bg-white dark:bg-[#202c33] text-slate-900 dark:text-white rounded-tl-xs"
                      }`}
                    >
                      {/* WhatsApp-style Chevron Menu Trigger */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuMsgId((prev) => (prev === m.id ? null : m.id));
                        }}
                        className="absolute top-1.5 right-1.5 p-1 rounded-full opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 transition cursor-pointer"
                        title="Message options"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>

                      {/* WhatsApp-style Popover Context Menu */}
                      {openMenuMsgId === m.id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={`absolute top-8 ${
                            isMine ? "right-0" : "left-0"
                          } w-52 rounded-2xl bg-white dark:bg-[#233138] border border-slate-200 dark:border-white/10 shadow-2xl p-2 z-30 space-y-1 text-xs`}
                        >
                          <div className="flex items-center justify-between px-1.5 py-1 border-b border-slate-100 dark:border-white/10">
                            {QUICK_REACTIONS.map((em) => (
                              <button
                                key={em}
                                type="button"
                                onClick={() => {
                                  void handleReact(m.id, em);
                                  setOpenMenuMsgId(null);
                                }}
                                className="hover:scale-125 transition text-base cursor-pointer"
                              >
                                {em}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setEditTarget(null);
                              setReplyTarget(m);
                              setOpenMenuMsgId(null);
                            }}
                            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-left font-medium cursor-pointer"
                          >
                            <Reply className="h-3.5 w-3.5" /> Reply
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              handleCopyMessage(m.body);
                              setOpenMenuMsgId(null);
                            }}
                            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-left font-medium cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5" /> Copy
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setForwardTarget(m);
                              setOpenMenuMsgId(null);
                            }}
                            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-left font-medium cursor-pointer"
                          >
                            <Forward className="h-3.5 w-3.5" /> Forward
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void handleStarMessage(m.id);
                              setOpenMenuMsgId(null);
                            }}
                            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-left font-medium cursor-pointer"
                          >
                            <Star className={`h-3.5 w-3.5 ${starredIds.has(m.id) ? "text-amber-500 fill-amber-500" : ""}`} />
                            {starredIds.has(m.id) ? "Unstar" : "Star"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void handlePin(m.id);
                              setOpenMenuMsgId(null);
                            }}
                            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-left font-medium cursor-pointer"
                          >
                            <Pin className="h-3.5 w-3.5" />
                            {channelMeta?.pinnedMessageId === m.id ? "Unpin" : "Pin"}
                          </button>
                          {isMine && !attachment && (
                            <button
                              type="button"
                              onClick={() => {
                                setReplyTarget(null);
                                setEditTarget(m);
                                setMessageText(m.body);
                                setOpenMenuMsgId(null);
                              }}
                              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-left font-medium cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" /> Edit
                            </button>
                          )}
                          {isMine && (
                            <button
                              type="button"
                              onClick={() => {
                                void handleDeleteMessage(m.id);
                                setOpenMenuMsgId(null);
                              }}
                              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-500/10 text-red-600 text-left font-medium cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </button>
                          )}
                        </div>
                      )}
                      {/* Sender Name for incoming messages */}
                      {!isMine && (
                        <div className="flex items-center gap-1.5 mb-1">
                          <span
                            className={`text-[11px] font-extrabold ${
                              isBotMsg ? "text-emerald-600 dark:text-emerald-400" : "text-[#ED2618]"
                            }`}
                          >
                            {m.senderName}
                          </span>
                          <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300">
                            {m.senderDepartment}
                          </span>
                        </div>
                      )}

                      {m.priority === "URGENT" && (
                        <div className="inline-flex items-center gap-1 rounded bg-red-600 text-white px-1.5 py-0.5 text-[9px] font-extrabold uppercase mb-1">
                          <AlertTriangle className="h-2.5 w-2.5" /> Urgent
                        </div>
                      )}

                      {/* Quoted Reply */}
                      {quote && (
                        <button
                          type="button"
                          onClick={() => scrollToMessage(quote.id)}
                          className="w-full text-left mb-1.5 rounded-lg border-l-4 border-[#ED2618] bg-black/5 dark:bg-white/5 px-2.5 py-1.5 text-[11px] cursor-pointer hover:bg-black/10"
                        >
                          <p className="font-bold text-[#ED2618]">{quote.senderName}</p>
                          <p className="text-slate-600 dark:text-slate-300 line-clamp-2">{quote.body}</p>
                        </button>
                      )}

                      {attachment?.type === "VOICE" ? (
                        <div className="space-y-1.5 min-w-[220px]">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                            <Mic className="h-3.5 w-3.5" />
                            <span>Voice Note {attachment.durationSec ? `(${attachment.durationSec}s)` : ""}</span>
                          </div>
                          <audio controls src={attachment.url} className="w-full h-9" />
                        </div>
                      ) : attachment?.type === "VIDEO" ? (
                        <div className="space-y-1.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={attachment.url}
                            alt={attachment.fileName || "Image"}
                            className="max-h-64 rounded-xl object-cover border border-black/10"
                          />
                          {attachment.fileName && (
                            <p className="text-[11px] opacity-80">{attachment.fileName}</p>
                          )}
                        </div>
                      ) : attachment?.type === "FILE" ? (
                        <a
                          href={attachment.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2.5 rounded-xl bg-black/5 dark:bg-white/10 px-3 py-2 hover:bg-black/10"
                        >
                          <FileText className="h-5 w-5 text-[#ED2618] shrink-0" />
                          <span className="text-xs font-bold underline truncate max-w-[200px]">
                            {attachment.fileName || m.body}
                          </span>
                        </a>
                      ) : attachment?.type === "MEETING" ? (
                        <div className="space-y-2 rounded-xl bg-slate-900 text-white p-3 min-w-[230px]">
                          <div className="flex items-center gap-2 text-emerald-400 text-[11px] font-extrabold uppercase">
                            <Video className="h-4 w-4" />
                            <span>{attachment.callMode === "AUDIO" ? "Voice Call" : "Video Meeting"}</span>
                          </div>
                          <p className="text-xs font-bold">{attachment.title || m.body}</p>
                          <button
                            type="button"
                            onClick={() => router.push(attachment.url)}
                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#ED2618] hover:bg-red-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Join Live Room
                          </button>
                        </div>
                      ) : (
                        <p className="whitespace-pre-wrap break-words">{m.body}</p>
                      )}

                      {/* Timestamp + Edited + Starred + WhatsApp Blue Read Receipts */}
                      <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-slate-500 dark:text-slate-300/80">
                        {starredIds.has(m.id) && <Star className="h-3 w-3 text-amber-500 fill-amber-500" />}
                        {channelMeta?.edited?.[m.id] && <span className="italic">(edited)</span>}
                        <span>{formatShortTime(m.createdAt)}</span>
                        {isMine && (
                          <CheckCheck
                            className={`h-3.5 w-3.5 ${
                              isReadByOthers ? "text-sky-500" : "text-slate-400"
                            }`}
                          />
                        )}
                      </div>
                    </div>

                    {/* Reaction Pills */}
                    {Object.keys(msgReactions).length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1 px-1">
                        {Object.entries(msgReactions).map(([emoji, users]) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => handleReact(m.id, emoji)}
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] border shadow-xs cursor-pointer ${
                              users.includes(currentUserId)
                                ? "bg-sky-50 border-sky-300 text-sky-800 dark:bg-sky-900/40 dark:border-sky-500/40 dark:text-sky-200"
                                : "bg-white dark:bg-[#202c33] border-slate-200 dark:border-white/10"
                            }`}
                          >
                            <span>{emoji}</span>
                            <span className="font-bold">{users.length}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </React.Fragment>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Bottom Composer */}
        <footer className="bg-white dark:bg-[#202c33] border-t border-slate-200/80 dark:border-white/10 p-3 space-y-2 relative">
          {/* Quick Bot Prompts */}
          {isBotActive && (
            <div className="flex flex-wrap items-center gap-1.5 pb-1">
              {[
                "Show all synced staff",
                "What is my leave balance?",
                "Check payroll status",
                "Check KPI & performance status",
                "How do 5-day onboarding links work?",
                "Draft a team announcement",
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void handleSendMessage(undefined, prompt)}
                  className="rounded-full bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          {/* Edit / Reply Preview */}
          {editTarget && (
            <div className="flex items-center justify-between rounded-xl border-l-4 border-sky-500 bg-sky-50 dark:bg-sky-950/40 px-3 py-1.5 text-xs">
              <div className="min-w-0">
                <p className="font-bold text-sky-600">Editing Message</p>
                <p className="text-slate-500 truncate">{editTarget.body}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditTarget(null);
                  setMessageText("");
                }}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {replyTarget && (
            <div className="flex items-center justify-between rounded-xl border-l-4 border-[#ED2618] bg-slate-100 dark:bg-[#111b21] px-3 py-1.5 text-xs">
              <div className="min-w-0">
                <p className="font-bold text-[#ED2618]">Replying to {replyTarget.senderName}</p>
                <p className="text-slate-500 truncate">{replyTarget.body}</p>
              </div>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Emoji Picker Popover */}
          {showEmojiPicker && (
            <div className="absolute bottom-16 left-4 rounded-2xl bg-white dark:bg-[#233138] border border-slate-200 dark:border-white/10 p-2 shadow-xl flex flex-wrap gap-1.5 z-20">
              {COMPOSER_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => {
                    setMessageText((prev) => prev + em);
                    setShowEmojiPicker(false);
                  }}
                  className="text-lg hover:scale-125 transition p-1 cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          )}

          {isRecording ? (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-500/30 px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-red-700 dark:text-red-300">
                <span className="h-2.5 w-2.5 rounded-full bg-red-600 animate-pulse" />
                <span>Recording Voice Note... {String(Math.floor(recordingSec / 60)).padStart(2, "0")}:{String(recordingSec % 60).padStart(2, "0")}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={cancelVoiceRecording}
                  className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void sendVoiceNote()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#ED2618] px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  <Square className="h-3 w-3" /> Send Voice Note
                </button>
              </div>
            </div>
          ) : (
          <form onSubmit={handleSendMessage} className="flex items-end gap-2">
            <button
              type="button"
              onClick={() => setShowEmojiPicker((v) => !v)}
              className="h-10 w-10 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 shrink-0 cursor-pointer"
              title="Insert Emoji"
            >
              <Smile className="h-5 w-5" />
            </button>

            {activeChannelId && !isBotActive && (
              <>
                <input
                  ref={fileAttachInputRef}
                  type="file"
                  accept="image/*,.pdf,.doc,.docx,.xlsx,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    void handleFileAttachment(f);
                  }}
                />
                <button
                  type="button"
                  disabled={uploadingFile}
                  onClick={() => fileAttachInputRef.current?.click()}
                  className="h-10 w-10 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 shrink-0 cursor-pointer disabled:opacity-50"
                  title="Attach Image or Document"
                >
                  <Paperclip className="h-4 w-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setPriority((p) => (p === "NORMAL" ? "URGENT" : "NORMAL"))}
              className={`h-10 px-2.5 rounded-xl text-[11px] font-extrabold shrink-0 cursor-pointer border ${
                priority === "URGENT"
                  ? "bg-red-600 text-white border-red-600"
                  : "bg-slate-50 dark:bg-[#111b21] text-slate-500 border-slate-200 dark:border-white/10"
              }`}
              title="Toggle Urgent Priority"
            >
              {priority === "URGENT" ? "URGENT" : "Normal"}
            </button>

            <textarea
              rows={1}
              value={messageText}
              onChange={(e) => {
                setMessageText(e.target.value);
                pingTyping(activeChannelId);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendMessage();
                }
              }}
              placeholder={
                isBotActive
                  ? "Ask Dexta AI Assistant anything..."
                  : "Type a message (or @dexta to summon the bot)..."
              }
              className="flex-1 resize-none rounded-xl bg-slate-100 dark:bg-[#2a3942] px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none max-h-32"
            />

            {!isBotActive && activeChannelId && !messageText.trim() && (
              <button
                type="button"
                onClick={() => void startVoiceRecording()}
                className="h-10 w-10 rounded-xl bg-slate-100 dark:bg-[#2a3942] hover:bg-slate-200 text-slate-700 dark:text-white flex items-center justify-center shrink-0 cursor-pointer transition"
                title="Record Voice Note"
              >
                <Mic className="h-4 w-4 text-[#ED2618]" />
              </button>
            )}

            <button
              type="submit"
              disabled={isSending || !messageText.trim()}
              className="h-10 w-10 rounded-xl bg-[#ED2618] hover:bg-red-700 text-white flex items-center justify-center shrink-0 disabled:opacity-50 cursor-pointer transition"
              title="Send Message"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
          )}
        </footer>
      </section>

      {/* Modal: Forward Message */}
      <Modal
        isOpen={Boolean(forwardTarget)}
        onClose={() => setForwardTarget(null)}
        title="Forward Message"
        description="Select a channel or colleague to forward this message to."
      >
        <div className="space-y-3 text-xs max-h-80 overflow-y-auto">
          <div className="space-y-1">
            <p className="font-bold text-slate-500 uppercase text-[10px]">Team Channels</p>
            {teamChannels.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => void handleForwardTo({ channelId: ch.id, label: ch.name })}
                className="w-full text-left rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2 font-bold hover:bg-slate-50 dark:hover:bg-white/[0.04] cursor-pointer"
              >
                # {ch.name}
              </button>
            ))}
          </div>
          {colleagues.length > 0 && (
            <div className="space-y-1 pt-2">
              <p className="font-bold text-slate-500 uppercase text-[10px]">Colleagues</p>
              {colleagues.map((col) => (
                <button
                  key={col.id}
                  type="button"
                  onClick={() =>
                    void handleForwardTo({ recipientUserId: col.id, label: col.fullName })
                  }
                  className="w-full text-left rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2 font-bold hover:bg-slate-50 dark:hover:bg-white/[0.04] cursor-pointer flex justify-between"
                >
                  <span>{col.fullName}</span>
                  <span className="text-slate-400 font-normal">{col.department}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* Modal: Start / Invite Staff to Video or Voice Meeting */}
      <Modal
        isOpen={meetingModalOpen}
        onClose={() => !startingMeeting && setMeetingModalOpen(false)}
        title={`Start ${meetingForm.callMode === "VIDEO" ? "Video Meeting" : "Voice Call"} & Invite Staff`}
        description="Select which colleagues should be invited. Every selected staff member receives an in-app alert and Dexta-branded email invite."
      >
        <form onSubmit={handleStartMeeting} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              required
              placeholder="Meeting Title"
              value={meetingForm.title}
              onChange={(e) => setMeetingForm((p) => ({ ...p, title: e.target.value }))}
              className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
            />
            <select
              value={meetingForm.callMode}
              onChange={(e) =>
                setMeetingForm((p) => ({ ...p, callMode: e.target.value as "VIDEO" | "AUDIO" }))
              }
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
            >
              <option value="VIDEO">Video Meeting</option>
              <option value="AUDIO">Voice Call</option>
            </select>
          </div>
          <input
            type="text"
            placeholder="Agenda / Topic (Optional)"
            value={meetingForm.agenda}
            onChange={(e) => setMeetingForm((p) => ({ ...p, agenda: e.target.value }))}
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-3 py-2"
          />

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-700 dark:text-slate-200">
                Invite Staff ({meetingForm.invitedUserIds.length}/{colleagues.length})
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setMeetingForm((p) => ({ ...p, invitedUserIds: colleagues.map((c) => c.id) }))
                  }
                  className="text-emerald-600 font-bold hover:underline cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setMeetingForm((p) => ({ ...p, invitedUserIds: [] }))}
                  className="text-slate-500 font-bold hover:underline cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5">
              {colleagues.length === 0 ? (
                <p className="p-3 text-slate-400">No other active staff accounts found.</p>
              ) : (
                colleagues.map((col) => {
                  const checked = meetingForm.invitedUserIds.includes(col.id);
                  return (
                    <label
                      key={col.id}
                      className="flex items-center gap-2.5 px-3 py-2 hover:bg-slate-50 dark:hover:bg-white/[0.03] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setMeetingForm((p) => ({
                            ...p,
                            invitedUserIds: checked
                              ? p.invitedUserIds.filter((id) => id !== col.id)
                              : [...p.invitedUserIds, col.id],
                          }))
                        }
                      />
                      <span className="font-bold text-slate-900 dark:text-white">{col.fullName}</span>
                      <span className="text-[10px] text-slate-500 ml-auto">
                        {col.department} {col.employeeNumber ? `• ${col.employeeNumber}` : ""}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMeetingModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={startingMeeting}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {startingMeeting ? "Starting & Notifying..." : "Start Meeting & Notify Staff"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
