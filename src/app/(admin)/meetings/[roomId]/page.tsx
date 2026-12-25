"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Copy,
  Users,
  ShieldCheck,
} from "lucide-react";
import { useToast } from "@/components/ui/Toast";

interface Participant {
  userId: string;
  name: string;
  department: string;
  lastSeen: number;
}

export default function DextaVideoMeetingRoomPage() {
  const params = useParams<{ roomId: string }>();
  const router = useRouter();
  const { success: toastSuccess, error: toastError } = useToast();
  const roomId = params?.roomId || "";

  const [roomTitle, setRoomTitle] = React.useState("Dexta Africa Video Meeting");
  const [hostName, setHostName] = React.useState("");
  const [accessDenied, setAccessDenied] = React.useState(false);
  const [participants, setParticipants] = React.useState<Participant[]>([]);
  const [currentUserId, setCurrentUserId] = React.useState("");

  const [micOn, setMicOn] = React.useState(true);
  const [camOn, setCamOn] = React.useState(true);
  const [screenSharing, setScreenSharing] = React.useState(false);
  const [remoteStreams, setRemoteStreams] = React.useState<Record<string, MediaStream>>({});

  const localVideoRef = React.useRef<HTMLVideoElement | null>(null);
  const localStreamRef = React.useRef<MediaStream | null>(null);
  const peersRef = React.useRef<Record<string, RTCPeerConnection>>({});
  const handledSignalsRef = React.useRef<Set<string>>(new Set());

  const sendSignal = React.useCallback(
    async (toUserId: string, type: "offer" | "answer" | "ice", payload: unknown) => {
      await fetch("/api/messages/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "signal",
          roomId,
          toUserId,
          type,
          payload,
        }),
      }).catch(() => {});
    },
    [roomId]
  );

  const getOrCreatePeer = React.useCallback(
    (peerUserId: string): RTCPeerConnection => {
      if (peersRef.current[peerUserId]) return peersRef.current[peerUserId];

      const pc = new RTCPeerConnection({
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
      });

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void sendSignal(peerUserId, "ice", event.candidate.toJSON());
        }
      };

      pc.ontrack = (event) => {
        const [stream] = event.streams;
        if (stream) {
          setRemoteStreams((prev) => ({ ...prev, [peerUserId]: stream }));
        }
      };

      peersRef.current[peerUserId] = pc;
      return pc;
    },
    [sendSignal]
  );

  // Initialize local camera & mic
  React.useEffect(() => {
    let mounted = true;
    navigator.mediaDevices
      ?.getUserMedia({ video: true, audio: true })
      .then((stream) => {
        if (!mounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      })
      .catch(() => {
        // Fallback to audio-only if camera unavailable
        navigator.mediaDevices
          ?.getUserMedia({ audio: true })
          .then((stream) => {
            if (!mounted) return;
            localStreamRef.current = stream;
            setCamOn(false);
          })
          .catch(() => {
            setCamOn(false);
            setMicOn(false);
          });
      });

    const peers = peersRef.current;
    return () => {
      mounted = false;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      Object.values(peers).forEach((pc) => pc.close());
    };
  }, []);

  // Poll room presence & WebRTC signals
  React.useEffect(() => {
    if (!roomId) return;
    let active = true;

    const pollRoom = async () => {
      try {
        const res = await fetch(`/api/messages/meetings?roomId=${encodeURIComponent(roomId)}`, {
          cache: "no-store",
        });
        if (res.status === 403) {
          setAccessDenied(true);
          return;
        }
        if (!res.ok || !active) return;
        const data = await res.json();
        const meId: string = data.currentUserId || "";
        setCurrentUserId(meId);
        setRoomTitle(data.room?.title || "Dexta Africa Video Meeting");
        setHostName(data.room?.hostName || "");
        const list: Participant[] = data.room?.participants || [];
        setParticipants(list);

        // Initiate offers to peers with lexicographically larger ID to avoid glare
        for (const p of list) {
          if (p.userId !== meId && meId < p.userId && !peersRef.current[p.userId]) {
            const pc = getOrCreatePeer(p.userId);
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            await sendSignal(p.userId, "offer", offer);
          }
        }

        // Process incoming signals
        for (const sig of data.signals || []) {
          if (handledSignalsRef.current.has(sig.id)) continue;
          handledSignalsRef.current.add(sig.id);
          const pc = getOrCreatePeer(sig.fromUserId);
          if (sig.type === "offer") {
            await pc.setRemoteDescription(new RTCSessionDescription(sig.payload));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await sendSignal(sig.fromUserId, "answer", answer);
          } else if (sig.type === "answer") {
            if (!pc.currentRemoteDescription) {
              await pc.setRemoteDescription(new RTCSessionDescription(sig.payload));
            }
          } else if (sig.type === "ice") {
            await pc.addIceCandidate(new RTCIceCandidate(sig.payload)).catch(() => {});
          }
        }
      } catch {
        // silent poll fallback
      }
    };

    void pollRoom();
    const timer = setInterval(pollRoom, 2500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [roomId, getOrCreatePeer, sendSignal]);

  const toggleMic = () => {
    const next = !micOn;
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    setMicOn(next);
  };

  const toggleCam = () => {
    const next = !camOn;
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    setCamOn(next);
  };

  const toggleScreenShare = async () => {
    if (screenSharing) {
      setScreenSharing(false);
      return;
    }
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = screenStream.getVideoTracks()[0];
      if (!screenTrack) return;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = screenStream;
      }
      for (const pc of Object.values(peersRef.current)) {
        const sender = pc.getSenders().find((s) => s.track?.kind === "video");
        if (sender) await sender.replaceTrack(screenTrack);
      }
      setScreenSharing(true);
      screenTrack.onended = () => {
        setScreenSharing(false);
        if (localVideoRef.current && localStreamRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
        }
      };
    } catch {
      toastError("Screen Share Cancelled", "Could not start screen sharing.");
    }
  };

  const handleLeave = async () => {
    await fetch("/api/messages/meetings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "leave", roomId }),
    }).catch(() => {});
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    router.push("/messages");
  };

  const remoteEntries = Object.entries(remoteStreams);

  if (accessDenied) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-slate-950 text-white border border-red-500/30 p-8 text-center space-y-4">
          <h1 className="text-lg font-extrabold text-red-400">Private Meeting Room</h1>
          <p className="text-xs text-slate-300">
            You were not included on the invite list for this meeting. Ask the host to add you or start a new meeting from Dexta Messenger.
          </p>
          <button
            type="button"
            onClick={() => router.push("/messages")}
            className="rounded-xl bg-[#ED2618] px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            Back to Messages
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-7.5rem)] rounded-3xl bg-slate-950 text-white border border-slate-800 flex flex-col overflow-hidden">
      {/* Top Bar */}
      <header className="px-6 py-4 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" /> Dexta Encrypted Video Room
          </div>
          <h1 className="text-base font-extrabold">{roomTitle}</h1>
          <p className="text-xs text-slate-400">
            Room: <span className="font-mono">{roomId}</span>
            {hostName ? ` • Host: ${hostName}` : ""}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 px-3 py-1.5 text-xs font-bold">
            <Users className="h-3.5 w-3.5 text-emerald-400" />
            {participants.length} In Call
          </span>
          <button
            type="button"
            onClick={() => {
              const link = `${window.location.origin}/meetings/${roomId}`;
              navigator.clipboard?.writeText(link);
              toastSuccess("Invite Copied", "Meeting link copied to clipboard.");
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 px-3.5 py-2 text-xs font-bold cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" /> Copy Invite Link
          </button>
        </div>
      </header>

      {/* Video Stage */}
      <main className="flex-1 p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-center">
        {/* Local Video Tile */}
        <div className="relative aspect-video rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden shadow-lg">
          <video
            ref={localVideoRef}
            autoPlay
            muted
            playsInline
            className="w-full h-full object-cover"
          />
          {!camOn && !screenSharing && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-900 text-slate-400 text-xs font-bold">
              Camera Off
            </div>
          )}
          <div className="absolute bottom-3 left-3 rounded-lg bg-black/70 px-2.5 py-1 text-xs font-bold flex items-center gap-1.5">
            <span>You ({micOn ? "Mic On" : "Muted"})</span>
          </div>
        </div>

        {/* Remote Video Tiles */}
        {remoteEntries.map(([peerId, stream]) => {
          const info = participants.find((p) => p.userId === peerId);
          return (
            <RemoteVideoTile
              key={peerId}
              stream={stream}
              label={info ? `${info.name} (${info.department})` : "Colleague"}
            />
          );
        })}

        {remoteEntries.length === 0 && (
          <div className="aspect-video rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 flex flex-col items-center justify-center p-6 text-center space-y-2">
            <Video className="h-8 w-8 text-slate-500" />
            <p className="text-sm font-bold text-slate-300">Waiting for colleagues to join...</p>
            <p className="text-xs text-slate-500 max-w-xs">
              Share the meeting card in your channel or copy the invite link above. Participants appear here automatically.
            </p>
          </div>
        )}
      </main>

      {/* Bottom Controls */}
      <footer className="px-6 py-4 bg-slate-900/90 border-t border-slate-800 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={toggleMic}
          className={`h-12 w-12 rounded-full flex items-center justify-center transition cursor-pointer ${
            micOn ? "bg-slate-800 hover:bg-slate-700" : "bg-red-600 hover:bg-red-700"
          }`}
          title={micOn ? "Mute Mic" : "Unmute Mic"}
        >
          {micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
        </button>

        <button
          type="button"
          onClick={toggleCam}
          className={`h-12 w-12 rounded-full flex items-center justify-center transition cursor-pointer ${
            camOn ? "bg-slate-800 hover:bg-slate-700" : "bg-red-600 hover:bg-red-700"
          }`}
          title={camOn ? "Turn Off Camera" : "Turn On Camera"}
        >
          {camOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
        </button>

        <button
          type="button"
          onClick={toggleScreenShare}
          className={`h-12 px-4 rounded-full flex items-center gap-2 text-xs font-bold transition cursor-pointer ${
            screenSharing ? "bg-emerald-600 hover:bg-emerald-700" : "bg-slate-800 hover:bg-slate-700"
          }`}
        >
          <MonitorUp className="h-4 w-4" />
          {screenSharing ? "Sharing Screen" : "Share Screen"}
        </button>

        <button
          type="button"
          onClick={handleLeave}
          className="h-12 px-5 rounded-full bg-[#ED2618] hover:bg-red-700 flex items-center gap-2 text-xs font-bold cursor-pointer"
        >
          <PhoneOff className="h-4 w-4" /> Leave Call
        </button>
      </footer>
    </div>
  );
}

function RemoteVideoTile({ stream, label }: { stream: MediaStream; label: string }) {
  const ref = React.useRef<HTMLVideoElement | null>(null);
  React.useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);

  return (
    <div className="relative aspect-video rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden shadow-lg">
      <video ref={ref} autoPlay playsInline className="w-full h-full object-cover" />
      <div className="absolute bottom-3 left-3 rounded-lg bg-black/70 px-2.5 py-1 text-xs font-bold">
        {label}
      </div>
    </div>
  );
}
