"use client";

import { useChat } from "@ai-sdk/react";
import { TextStreamChatTransport } from "ai";
import { useState, useEffect, useRef, useCallback, FormEvent, lazy, Suspense } from "react";
import {
  GraduationCap,
  Moon,
  Sun,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Radio,
  X,
  Trash2,
  AArrowUp,
  AArrowDown,
  MessageSquare,
  Phone,
} from "lucide-react";
import Link from "next/link";
import { parseSuggestions } from "@/lib/suggestions";
import ChatInput from "./ChatInput";
import MessageBubble from "./MessageBubble";
import SuggestionChips from "./SuggestionChips";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { useTTS } from "@/hooks/useTTS";
import AvatarInfoCard from "./cards/AvatarInfoCard";

const AvatarScene = lazy(() => import("./AvatarScene"));

type LiveState = "IDLE" | "LISTENING" | "PROCESSING" | "SPEAKING";

const STORAGE_KEY = "campusbot-avatar-messages";
const FONT_SIZE_KEY = "campusbot-avatar-fontsize";
const AVATAR_SESSION_KEY = "campusbot-avatar-session-id";

function getOrCreateAvatarSessionId(): string {
  let id = sessionStorage.getItem(AVATAR_SESSION_KEY);
  if (!id) {
    id = `avatar-${crypto.randomUUID()}`;
    sessionStorage.setItem(AVATAR_SESSION_KEY, id);
  }
  return id;
}

function syncAvatarSession(messages: Array<{ role: string; content: string }>) {
  const sessionId = getOrCreateAvatarSessionId();
  fetch("/api/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      session_id: sessionId,
      messages,
      lead_data: { platform: "avatar-kiosko" },
    }),
  }).catch(() => {});
}

function getMessageText(msg: {
  parts: Array<{ type: string; text?: string }>;
}): string {
  return msg.parts
    .filter((p) => p.type === "text" && p.text)
    .map((p) => p.text)
    .join("");
}

export default function AvatarChat() {
  const [theme, setTheme] = useState<"dark" | "light">("light");
  const [input, setInput] = useState("");
  const [mounted, setMounted] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [liveMode, setLiveMode] = useState(false);
  const [liveState, setLiveState] = useState<LiveState>("IDLE");
  const [fontSize, setFontSize] = useState(14);
  const [showAdvisor, setShowAdvisor] = useState(false);
  const [avatarPrivacy, setAvatarPrivacy] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const lastSpokenLengthRef = useRef(0);
  const lastSpokenIdRef = useRef<string | null>(null);
  const prevStatusRef = useRef<string>("ready");

  const { messages, sendMessage, status, setMessages } = useChat({
    transport: new TextStreamChatTransport({ api: "/api/chat?mode=instructor" }),
  });

  const {
    isListening,
    transcript,
    isSupported: sttSupported,
    startListening,
    stopListening,
    resetTranscript,
    setKeepAlive,
  } = useSpeechRecognition();

  const {
    isSpeakingTTS,
    enqueueChunk,
    flushRemaining,
    stop: stopTTS,
    isSupported: ttsSupported,
  } = useTTS();

  const isLoading = status === "streaming" || status === "submitted";
  const isSpeaking = status === "streaming" || isSpeakingTTS;
  const isEmptyState = messages.length === 0;

  // === INCREMENTAL TTS: Feed streaming text chunk by chunk ===
  useEffect(() => {
    if (status !== "streaming" || !ttsEnabled || messages.length === 0) return;

    const lastMsg = messages[messages.length - 1];
    if (lastMsg.role !== "assistant") return;

    const fullText = getMessageText(lastMsg);

    if (lastMsg.id !== lastSpokenIdRef.current) {
      lastSpokenIdRef.current = lastMsg.id;
      lastSpokenLengthRef.current = 0;
    }

    const prevLen = lastSpokenLengthRef.current;
    if (fullText.length > prevLen) {
      const delta = fullText.slice(prevLen);
      lastSpokenLengthRef.current = fullText.length;
      enqueueChunk(delta);
    }
  }, [status, messages, ttsEnabled, enqueueChunk]);

  // === INCREMENTAL TTS: Flush remaining text when streaming ends ===
  useEffect(() => {
    if (prevStatusRef.current === "streaming" && status === "ready" && ttsEnabled) {
      flushRemaining();
    }
    prevStatusRef.current = status;
  }, [status, ttsEnabled, flushRemaining]);

  // === Update input field with speech transcript ===
  useEffect(() => {
    if (transcript && !liveMode) {
      setInput(transcript);
    }
  }, [transcript, liveMode]);

  // === Auto-send when user stops speaking (non-live mode) ===
  useEffect(() => {
    if (liveMode) return;
    if (!isListening && transcript.trim() && !isLoading) {
      sendMessage({ text: transcript.trim() });
      setInput("");
      resetTranscript();
    }
  }, [isListening, transcript, isLoading, sendMessage, resetTranscript, liveMode]);

  // === LIVE MODE STATE MACHINE ===

  useEffect(() => {
    if (!liveMode || liveState !== "LISTENING") return;
    if (!isListening && transcript.trim() && !isLoading) {
      stopListening();
      sendMessage({ text: transcript.trim() });
      resetTranscript();
      setLiveState("PROCESSING");
    }
  }, [liveMode, liveState, isListening, transcript, isLoading, sendMessage, resetTranscript, stopListening]);

  useEffect(() => {
    if (!liveMode || liveState !== "PROCESSING") return;
    if (status === "streaming" || isSpeakingTTS) {
      setLiveState("SPEAKING");
    }
  }, [liveMode, liveState, status, isSpeakingTTS]);

  // Mute mic while Amel is speaking — stop listening during SPEAKING state
  useEffect(() => {
    if (liveMode && liveState === "SPEAKING" && isListening) {
      stopListening();
    }
  }, [liveMode, liveState, isListening, stopListening]);

  // Wait for Amel to fully finish speaking before reactivating mic
  // Short delay to avoid re-activating during TTS sentence pauses
  useEffect(() => {
    if (!liveMode || liveState !== "SPEAKING") return;
    if (!isSpeakingTTS && status === "ready") {
      // Confirm TTS truly finished (not just a pause between sentences)
      const timer = setTimeout(() => {
        // Double-check TTS is still not speaking after the delay
        if (liveMode && !isSpeakingTTS) {
          resetTranscript();
          startListening();
          setLiveState("LISTENING");
        }
      }, 700);
      return () => clearTimeout(timer);
    }
  }, [liveMode, liveState, isSpeakingTTS, status, startListening, resetTranscript]);

  // === THEME + PERSISTENCE ===
  useEffect(() => {
    setMounted(true);
    const saved = localStorage.getItem("campusbot-avatar-theme") as "dark" | "light" | null;
    const initial = saved || "light";
    setTheme(initial);
    document.documentElement.setAttribute("data-theme", initial);

    const savedSize = localStorage.getItem(FONT_SIZE_KEY);
    if (savedSize) setFontSize(Number(savedSize));

    const privacyStatus = sessionStorage.getItem("campusbot-avatar-privacy");
    if (privacyStatus === "accepted") setAvatarPrivacy(true);
  }, []);

  // Restore messages
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
        }
      }
    } catch {
      // ignore
    }
  }, [setMessages]);

  // Persist messages + sync scoring
  useEffect(() => {
    if (status === "streaming" || status === "submitted") return;
    if (messages.length > 0) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
      } catch {
        // storage full
      }
      const normalized = messages.map((m) => ({
        role: m.role,
        content: getMessageText(m),
      }));
      syncAvatarSession(normalized);
    }
  }, [messages, status]);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("campusbot-avatar-theme", next);
  };

  const changeFontSize = (delta: number) => {
    setFontSize((prev) => {
      const next = Math.min(22, Math.max(12, prev + delta));
      localStorage.setItem(FONT_SIZE_KEY, String(next));
      return next;
    });
  };

  const clearHistory = useCallback(() => {
    if (isLoading) return;
    setMessages([]);
    localStorage.removeItem(STORAGE_KEY);
  }, [isLoading, setMessages]);

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    sendMessage({ text: input });
    setInput("");
  };

  const handleSuggestionClick = (text: string) => {
    if (isLoading) return;
    sendMessage({ text });
  };

  const [sttWarning, setSttWarning] = useState(false);

  const handleMicToggle = () => {
    if (!sttSupported) {
      setSttWarning(true);
      return;
    }
    if (isListening) {
      stopListening();
    } else {
      stopTTS();
      startListening();
    }
  };

  const toggleLiveMode = () => {
    if (!sttSupported) {
      setSttWarning(true);
      return;
    }

    if (liveMode) {
      setLiveMode(false);
      setLiveState("IDLE");
      setKeepAlive(false);
      stopListening();
      stopTTS();
    } else {
      setLiveMode(true);
      setLiveState("LISTENING");
      setTtsEnabled(true);
      setKeepAlive(true);
      stopTTS();
      resetTranscript();
      startListening();
    }
  };

  const getStatusColor = () => {
    if (isListening) return "#ef4444";
    if (isSpeakingTTS) return "var(--accent)";
    if (status === "streaming") return "var(--accent)";
    if (status === "submitted") return "#f59e0b";
    return "#22c55e";
  };

  const getStatusText = () => {
    if (liveMode && liveState === "LISTENING") return "Escuchando...";
    if (isListening) return "Escuchando...";
    if (isSpeakingTTS) return "Amel está hablando...";
    if (status === "streaming") return "Respondiendo...";
    if (status === "submitted") return "Pensando...";
    if (liveMode) return "Modo En Vivo";
    return "Listo";
  };

  // ============================
  // LIVE MODE: Full-screen avatar
  // ============================
  if (liveMode && mounted) {
    return (
      <div
        style={{
          background: "var(--bg-primary)",
          height: "100vh",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <Suspense fallback={null}>
          <AvatarScene isSpeaking={isSpeaking} isListening={isListening || liveState === "LISTENING"} />
        </Suspense>

        {/* Top bar — Salir + Borrar */}
        <div
          style={{
            position: "absolute",
            top: 16,
            right: 16,
            zIndex: 20,
            display: "flex",
            gap: 8,
          }}
        >
          <button
            onClick={() => { clearHistory(); }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "8px 16px",
              borderRadius: 24,
              border: "1px solid rgba(239,68,68,0.3)",
              background: "rgba(239,68,68,0.15)",
              backdropFilter: "blur(12px)",
              color: "#ef4444",
              cursor: "pointer",
              fontSize: 13,
              fontWeight: 500,
              transition: "all 0.2s ease",
            }}
            title="Borrar conversación y empezar de nuevo"
          >
            <Trash2 size={14} />
            Nueva conversación
          </button>
          <button
            onClick={toggleLiveMode}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "8px 16px",
              borderRadius: 24,
              border: "1px solid var(--bg-glass-border)",
              background: "var(--bg-glass)",
              backdropFilter: "blur(12px)",
              color: "var(--text-secondary)",
              cursor: "pointer",
              fontSize: 13,
              fontWeight: 500,
              transition: "all 0.2s ease",
            }}
          >
            <X size={16} />
            Salir
          </button>
        </div>

        {/* Instructional hint — positioned for both desktop and mobile */}
        {liveState === "LISTENING" && !transcript && (
          <div
            style={{
              position: "absolute",
              top: 80,
              left: "50%",
              transform: "translateX(-50%)",
              padding: "12px 20px",
              borderRadius: 16,
              background: "var(--bg-glass)",
              backdropFilter: "blur(16px)",
              border: "1px solid var(--bg-glass-border)",
              color: "var(--text-secondary)",
              fontSize: 14,
              textAlign: "center",
              zIndex: 15,
              opacity: 0.85,
              pointerEvents: "none",
              maxWidth: 260,
              lineHeight: 1.5,
            }}
          >
            🎤 Habla para hacer tu pregunta a Amel
          </div>
        )}

        {/* Speaking indicator */}
        {liveState === "SPEAKING" && (
          <div
            style={{
              position: "absolute",
              top: 80,
              left: "50%",
              transform: "translateX(-50%)",
              padding: "12px 20px",
              borderRadius: 16,
              background: "var(--bg-glass)",
              backdropFilter: "blur(16px)",
              border: "1px solid var(--chip-border)",
              color: "var(--accent)",
              fontSize: 14,
              textAlign: "center",
              zIndex: 15,
              opacity: 0.85,
              pointerEvents: "none",
              maxWidth: 260,
              lineHeight: 1.5,
            }}
          >
            🔊 Amel está respondiendo...
          </div>
        )}

        {transcript && liveState === "LISTENING" && (
          <div
            style={{
              position: "absolute",
              bottom: 80,
              left: "50%",
              transform: "translateX(-50%)",
              maxWidth: "80%",
              padding: "10px 20px",
              borderRadius: 16,
              background: "var(--bg-glass)",
              backdropFilter: "blur(16px)",
              border: "1px solid var(--bg-glass-border)",
              color: "var(--text-primary)",
              fontSize: 15,
              textAlign: "center",
              zIndex: 20,
            }}
          >
            {transcript}
          </div>
        )}

        <div
          style={{
            position: "absolute",
            bottom: 24,
            left: "50%",
            transform: "translateX(-50%)",
            padding: "8px 20px",
            borderRadius: 24,
            background: "var(--bg-glass)",
            backdropFilter: "blur(12px)",
            border: "1px solid var(--bg-glass-border)",
            fontSize: 14,
            color: "var(--text-secondary)",
            display: "flex",
            alignItems: "center",
            gap: 8,
            zIndex: 20,
          }}
        >
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: "50%",
              background: getStatusColor(),
              boxShadow: `0 0 8px ${getStatusColor()}`,
              animation:
                liveState === "LISTENING" ? "pulse 1.5s ease-in-out infinite" : "none",
            }}
          />
          {getStatusText()}
        </div>
      </div>
    );
  }

  // ============================
  // NORMAL MODE: Split layout
  // ============================
  return (
    <div
      style={{
        background: "var(--bg-primary)",
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <header className="chat-header">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div className="header-logo">
            <GraduationCap size={18} />
          </div>
          <span className="header-title" style={{ fontSize: 14 }}>
            CampusBot — Asistente Virtual UTI
          </span>
        </div>
        {mounted && (
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {/* Nav to chatbot */}
            <Link
              href="/"
              className="header-btn header-btn-label"
              title="Ir al ChatBot de texto"
              style={{ textDecoration: "none" }}
            >
              <MessageSquare size={14} />
              Chat
            </Link>
            {/* Live Mode toggle */}
            <button
              className="header-btn header-btn-label"
              onClick={toggleLiveMode}
              title="Modo En Vivo — conversa sin tocar botones"
            >
              <Radio size={14} />
              En Vivo
            </button>

            {/* Advisor contact */}
            <div style={{ position: "relative" }}>
              <button
                className="header-btn header-btn-label"
                onClick={() => setShowAdvisor(!showAdvisor)}
                title="Contacto asesora de admisiones"
                style={showAdvisor ? { background: "var(--accent-soft)", borderColor: "var(--accent)", color: "var(--accent)" } : undefined}
              >
                <Phone size={14} />
                Asesora
              </button>
              {showAdvisor && (
                <div className="advisor-popup">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>Asesora de Admisiones</span>
                    <button onClick={() => setShowAdvisor(false)} style={{ background: "none", border: "none", color: "var(--text-tertiary)", cursor: "pointer", padding: 2 }}>
                      <X size={14} />
                    </button>
                  </div>
                  <p style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Evelyn Sanchez</p>
                  <a
                    href="https://wa.me/593987621218"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "6px 14px",
                      borderRadius: 20,
                      background: "#25D366",
                      color: "#fff",
                      fontSize: 13,
                      fontWeight: 500,
                      textDecoration: "none",
                      marginTop: 4,
                    }}
                  >
                    <Phone size={13} />
                    +593 98 762 1218
                  </a>
                </div>
              )}
            </div>

            {/* Microphone toggle */}
            <button
              className="header-btn"
              onClick={handleMicToggle}
              aria-label={isListening ? "Detener micrófono" : "Activar micrófono"}
              title={isListening ? "Detener micrófono" : "Hablar con el asistente"}
              style={
                isListening
                  ? {
                      background: "rgba(239, 68, 68, 0.2)",
                      borderColor: "#ef4444",
                      color: "#ef4444",
                      animation: "pulse 1.5s ease-in-out infinite",
                    }
                  : undefined
              }
            >
              {isListening ? <MicOff size={16} /> : <Mic size={16} />}
            </button>

            {/* TTS toggle */}
            {ttsSupported && (
              <button
                className="header-btn"
                onClick={() => {
                  if (ttsEnabled) stopTTS();
                  setTtsEnabled(!ttsEnabled);
                }}
                title={ttsEnabled ? "Desactivar voz" : "Activar voz"}
                style={!ttsEnabled ? { opacity: 0.5 } : undefined}
              >
                {ttsEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
              </button>
            )}

            {/* Font size */}
            <button
              className="header-btn"
              onClick={() => changeFontSize(-1)}
              title="Reducir texto"
            >
              <AArrowDown size={14} />
            </button>
            <button
              className="header-btn"
              onClick={() => changeFontSize(1)}
              title="Aumentar texto"
            >
              <AArrowUp size={14} />
            </button>

            {/* Clear history */}
            {!isEmptyState && (
              <button
                className="header-btn header-btn-danger"
                onClick={clearHistory}
                title="Eliminar historial"
                disabled={isLoading}
              >
                <Trash2 size={16} />
              </button>
            )}

            {/* Theme toggle */}
            <button
              className="header-btn"
              onClick={toggleTheme}
              title={theme === "dark" ? "Modo claro" : "Modo oscuro"}
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        )}
      </header>

      {/* Main — Split: Avatar Left + Chat Right */}
      <main
        className="avatar-main-layout"
        style={{
          flex: 1,
          display: "flex",
          overflow: "hidden",
          minHeight: 0,
          position: "relative",
        }}
      >
        {/* ===== LEFT: Avatar ===== */}
        <div
          className="avatar-panel"
          style={{
            width: "55%",
            height: "100%",
            position: "relative",
            flexShrink: 0,
          }}
        >
          {mounted && (
            <Suspense
              fallback={
                <div
                  style={{
                    width: "100%",
                    height: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "var(--text-tertiary)",
                    fontSize: 14,
                  }}
                >
                  <div>
                    <div className="typing-dots" style={{ marginBottom: 8 }}>
                      <span />
                      <span />
                      <span />
                    </div>
                    Cargando escena 3D...
                  </div>
                </div>
              }
            >
              <AvatarScene isSpeaking={isSpeaking} isListening={isListening} />
            </Suspense>
          )}

          {/* Privacy info card overlay on avatar */}
          {!avatarPrivacy && mounted && (
            <div
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "rgba(0,0,0,0.4)",
                backdropFilter: "blur(4px)",
                zIndex: 10,
                padding: 20,
              }}
            >
              <AvatarInfoCard onAccept={() => setAvatarPrivacy(true)} />
            </div>
          )}

          {/* Status indicator overlay */}
          <div
            style={{
              position: "absolute",
              bottom: 16,
              left: "50%",
              transform: "translateX(-50%)",
              padding: "6px 16px",
              borderRadius: 20,
              background: "var(--bg-glass)",
              backdropFilter: "blur(12px)",
              border: "1px solid var(--bg-glass-border)",
              fontSize: 13,
              color: "var(--text-secondary)",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: getStatusColor(),
                boxShadow: `0 0 6px ${getStatusColor()}`,
              }}
            />
            {getStatusText()}
          </div>
        </div>

        {/* ===== RIGHT: Chat Panel ===== */}
        <div
          className="chat-panel"
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            overflowX: "hidden",
            overflowY: "auto",
            borderLeft: "1px solid var(--border-subtle)",
            minHeight: 0,
            WebkitOverflowScrolling: "touch",
          }}
        >
          {isEmptyState ? (
            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "0 20px",
                gap: 20,
              }}
            >
              <div style={{ textAlign: "center" }}>
                <div className="kicker" style={{ marginBottom: 10 }}>
                  Conversación en vivo
                </div>
                <h2
                  style={{
                    fontSize: "1.6rem",
                    color: "var(--text-primary)",
                    marginBottom: 8,
                  }}
                >
                  Pregunta lo que necesites
                </h2>
                <p
                  style={{
                    fontSize: "0.9rem",
                    color: "var(--text-secondary)",
                    maxWidth: 360,
                    lineHeight: 1.6,
                    margin: "0 auto",
                  }}
                >
                  Escribe tu consulta o presiona <strong>En Vivo</strong> para
                  conversar con Amel por voz.
                </p>
              </div>

              <div style={{ width: "100%", maxWidth: 440 }}>
                <ChatInput
                  input={input}
                  handleInputChange={handleInputChange}
                  handleSubmit={handleSubmit}
                  isLoading={isLoading}
                  isListening={isListening}
                  onMicToggle={handleMicToggle}
                  disabled={isSpeaking || !avatarPrivacy}
                  disabledMessage={!avatarPrivacy ? "Acepta la política para continuar" : "Amel está respondiendo..."}
                />
              </div>

              <SuggestionChips onChipClick={handleSuggestionClick} compact />
            </div>
          ) : (
            <>
              {/* Messages */}
              <div
                className="messages-container"
                style={{ fontSize }}
              >
                {messages.map((msg) => (
                  <MessageBubble
                    key={msg.id}
                    role={msg.role as "user" | "assistant"}
                    content={getMessageText(msg)}
                  />
                ))}
                {isLoading &&
                  (messages.length === 0 ||
                    messages[messages.length - 1]?.role !== "assistant") && (
                    <div style={{ alignSelf: "flex-start" }}>
                      <div className="bubble-bot">
                        <div className="typing-dots">
                          <span />
                          <span />
                          <span />
                        </div>
                      </div>
                    </div>
                  )}
                {/* Dynamic suggestion chips right after messages */}
                {!isLoading && (() => {
                  const lastAssistant = [...messages].reverse().find(m => m.role === "assistant");
                  const { suggestions } = lastAssistant
                    ? parseSuggestions(getMessageText(lastAssistant))
                    : { suggestions: [] };

                  if (suggestions.length > 0) {
                    return (
                      <div className="conversation-chips">
                        {suggestions.slice(0, 3).map((s, i) => (
                          <button key={i} className="chip chip-sm" onClick={() => handleSuggestionClick(s)}>
                            {s.replace(/^¿/, "").replace(/\?$/, "")}
                          </button>
                        ))}
                      </div>
                    );
                  }
                  return null;
                })()}

                <div ref={messagesEndRef} />
              </div>

              {/* Input */}
              <div className="input-container">
                <ChatInput
                  input={input}
                  handleInputChange={handleInputChange}
                  handleSubmit={handleSubmit}
                  isLoading={isLoading}
                  isListening={isListening}
                  onMicToggle={handleMicToggle}
                  disabled={isSpeaking}
                  disabledMessage="Amel está respondiendo..."
                />
              </div>
            </>
          )}
        </div>

        {/* STT not supported warning banner */}
        {sttWarning && (
          <div
            style={{
              position: "absolute",
              bottom: 80,
              left: "50%",
              transform: "translateX(-50%)",
              padding: "12px 20px",
              borderRadius: 12,
              background: "rgba(245, 158, 11, 0.15)",
              backdropFilter: "blur(12px)",
              border: "1px solid rgba(245, 158, 11, 0.3)",
              color: "#f59e0b",
              fontSize: 13,
              textAlign: "center",
              zIndex: 30,
              maxWidth: "90%",
              display: "flex",
              alignItems: "center",
              gap: 10,
            }}
          >
            <span style={{ lineHeight: 1.4 }}>
              Tu navegador no soporta reconocimiento de voz. Usa <strong>Google Chrome</strong> (en escritorio o Android) para hablar con Amel. Puedes escribir tu pregunta normalmente.
            </span>
            <button
              onClick={() => setSttWarning(false)}
              style={{
                background: "none",
                border: "none",
                color: "#f59e0b",
                cursor: "pointer",
                fontSize: 18,
                flexShrink: 0,
                padding: 4,
              }}
            >
              ✕
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
