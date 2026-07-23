"use client";

import { useChat } from "@ai-sdk/react";
import { TextStreamChatTransport } from "ai";
import { useState, useEffect, useRef, useCallback, useMemo, FormEvent } from "react";
import {
  Moon,
  Sun,
  GraduationCap,
  Trash2,
  AArrowUp,
  AArrowDown,
  User,
  Phone,
  HelpCircle,
  X,
  Compass,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { parseSuggestions } from "@/lib/suggestions";
import ChatInput from "./ChatInput";
import MessageBubble from "./MessageBubble";
import SuggestionChips from "./SuggestionChips";
import RegistrationCard, { type LeadData } from "./cards/RegistrationCard";

const STORAGE_KEY = "campusbot-messages";
const FONT_SIZE_KEY = "campusbot-fontsize";
const SESSION_ID_KEY = "campusbot-session-id";
const MODEL_KEY = "campusbot-model";

// Modelos seleccionables. Locales primero (Gemma 4, Qwen3); Gemini al final
// (solo para la investigación, corre en la nube de Google).
const MODELS = [
  { id: "gemma4:12b", label: "Gemma 4" },
  { id: "qwen3:14b", label: "Qwen3 14B" },
  { id: "gemini-2.5-flash", label: "Gemini Flash" },
];
const DEFAULT_MODEL = "gemma4:12b";

// Explicación de cada modelo (para el "?" del selector).
const MODEL_INFO: { id: string; label: string; tipo: string; desc: string }[] = [
  {
    id: "gemma4:12b",
    label: "Gemma 4",
    tipo: "Local · Recomendado",
    desc: "Modelo abierto de Google, ejecutado en los servidores de la universidad (no sale tu información a terceros). Multimodal y equilibrado, con un tono cercano y de acompañamiento. Es el predeterminado.",
  },
  {
    id: "qwen3:14b",
    label: "Qwen3 14B",
    tipo: "Local",
    desc: "Modelo abierto, también local. Destaca siguiendo instrucciones y en razonamiento; sus respuestas tienden a ser más directas y estructuradas.",
  },
  {
    id: "gemini-2.5-flash",
    label: "Gemini Flash",
    tipo: "Nube (solo investigación)",
    desc: "Modelo en la nube de Google (gemini-2.5-flash). Muy rápido, pero procesa en servidores externos. Se incluye solo con fines de investigación/comparación, no para el uso local por defecto.",
  },
];

function getOrCreateSessionId(): string {
  let id = sessionStorage.getItem(SESSION_ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(SESSION_ID_KEY, id);
  }
  return id;
}

/** Fire-and-forget: sync session to backend for scoring */
function syncSession(
  messages: Array<{ role: string; content: string }>,
  leadData?: Record<string, string | boolean | null>
) {
  const sessionId = getOrCreateSessionId();
  fetch("/api/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      session_id: sessionId,
      messages,
      lead_data: leadData || null,
    }),
  }).catch(() => {/* ignore sync errors */});
}

function getMessageText(msg: {
  parts: Array<{ type: string; text?: string }>;
}): string {
  return msg.parts
    .filter((p) => p.type === "text" && p.text)
    .map((p) => p.text)
    .join("");
}

export default function CampusBot() {
  const [theme, setTheme] = useState<"dark" | "light">("light");
  const [input, setInput] = useState("");
  const [mounted, setMounted] = useState(false);
  const [fontSize, setFontSize] = useState(15);
  const [model, setModel] = useState(DEFAULT_MODEL);
  const modelRef = useRef(DEFAULT_MODEL);
  const [showModelInfo, setShowModelInfo] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // El transport se crea una sola vez; el modelo actual se inyecta como ?model=
  // vía un fetch custom que lee el ref (siempre actualizado), sin perder el chat.
  useEffect(() => {
    modelRef.current = model;
  }, [model]);

  const transport = useMemo(
    () =>
      new TextStreamChatTransport({
        api: "/api/chat",
        fetch: ((input: RequestInfo | URL, init?: RequestInit) => {
          const url = typeof input === "string" ? input : input.toString();
          const sep = url.includes("?") ? "&" : "?";
          return fetch(
            `${url}${sep}model=${encodeURIComponent(modelRef.current)}`,
            init,
          );
        }) as typeof fetch,
      }),
    [],
  );

  const { messages, sendMessage, status, setMessages } = useChat({ transport });

  const isLoading = status === "streaming" || status === "submitted";

  useEffect(() => {
    setMounted(true);
    const saved = localStorage.getItem("campusbot-theme") as "dark" | "light" | null;
    if (saved) {
      setTheme(saved);
      document.documentElement.setAttribute("data-theme", saved);
    } else {
      document.documentElement.setAttribute("data-theme", "light");
    }
    const savedSize = localStorage.getItem(FONT_SIZE_KEY);
    if (savedSize) setFontSize(Number(savedSize));
    const savedModel = localStorage.getItem(MODEL_KEY);
    if (savedModel && MODELS.some((m) => m.id === savedModel)) {
      setModel(savedModel);
      modelRef.current = savedModel;
    }
  }, []);

  const changeModel = (id: string) => {
    setModel(id);
    modelRef.current = id;
    localStorage.setItem(MODEL_KEY, id);
  };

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

  useEffect(() => {
    if (status === "streaming" || status === "submitted") return;
    if (messages.length > 0) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
      } catch {
        // storage full
      }
      // Sync session for scoring (fire-and-forget)
      const normalized = messages.map((m) => ({
        role: m.role,
        content: getMessageText(m),
      }));
      const leadRaw = sessionStorage.getItem("campusbot-lead");
      const leadData = leadRaw ? JSON.parse(leadRaw) : null;
      syncSession(normalized, leadData);
    }
  }, [messages, status]);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("campusbot-theme", next);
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

  const [onboardingDone, setOnboardingDone] = useState(false);
  const [userName, setUserName] = useState<string | null>(null);
  const isEmptyState = messages.length === 0;

  // Check onboarding status on mount
  useEffect(() => {
    const status = sessionStorage.getItem("campusbot-onboarding");
    if (status === "complete" || status === "skipped") {
      setOnboardingDone(true);
    }
    const lead = sessionStorage.getItem("campusbot-lead");
    if (lead) {
      try {
        const parsed = JSON.parse(lead);
        if (parsed.nombre) setUserName(parsed.nombre);
      } catch { /* ignore */ }
    }

    // Vinculacion con flujo de evaluacion (Grupo B)
    // Si la URL trae ?participant_id=P-B0X, lo guardamos y vinculamos al backend.
    try {
      const params = new URLSearchParams(window.location.search);
      const pid = params.get("participant_id");
      if (pid && /^P-B\d+$/.test(pid)) {
        sessionStorage.setItem("campusbot-participant-id", pid);
        const sessionId = getOrCreateSessionId();
        fetch("/api/evaluacion/link-session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ participant_id: pid, session_id: sessionId }),
        }).catch(() => { /* ignore */ });
        // Auto-skip onboarding card para no estorbar al participante
        sessionStorage.setItem("campusbot-onboarding", "skipped");
        setOnboardingDone(true);
      }
    } catch { /* ignore */ }
  }, []);

  return (
    <div
      style={{
        background: "var(--bg-primary)",
        width: "100%",
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Background glow */}
      <div className="glow-arc" />

      {/* Header */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 20,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "12px 20px",
          background: "var(--header-bg)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          borderBottom: "1px solid var(--border-subtle)",
          flexShrink: 0,
          width: "100%",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 11,
              background: "linear-gradient(150deg, var(--accent), var(--accent-hover))",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#fff",
              boxShadow: "var(--shadow-accent)",
              flexShrink: 0,
            }}
          >
            <GraduationCap size={20} />
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span
              style={{
                fontWeight: 800,
                fontSize: 17,
                color: "var(--text-primary)",
                letterSpacing: "-0.02em",
                lineHeight: 1.1,
              }}
            >
              CampusBot
            </span>
            <span className="header-sub" style={{ fontSize: 11.5, color: "var(--text-tertiary)", whiteSpace: "nowrap" }}>
              Asistente Virtual · Facultad de Ingeniería UTI
            </span>
          </div>
        </div>
        {mounted && (
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <select
              value={model}
              onChange={(e) => changeModel(e.target.value)}
              title="Modelo de IA (local)"
              aria-label="Seleccionar modelo de IA"
              style={{
                height: 32,
                borderRadius: 8,
                border: "1px solid var(--border-subtle)",
                background: "var(--header-bg)",
                color: "var(--text-primary)",
                fontSize: 12,
                fontWeight: 600,
                padding: "0 6px",
                cursor: "pointer",
              }}
            >
              {MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            <button
              className="header-btn"
              onClick={() => setShowModelInfo(true)}
              title="¿Qué modelo elegir? Explicación de cada uno"
              aria-label="Información de los modelos"
            >
              <HelpCircle size={16} />
            </button>
            <Link
              href="/avatar"
              className="header-btn header-btn-label joe-glow-btn"
              title="Hablar con Amel — Avatar virtual con voz"
              style={{ textDecoration: "none" }}
            >
              <User size={14} />
              Amel
            </Link>
            <button
              className="header-btn"
              onClick={() => changeFontSize(-1)}
              title="Reducir tamaño de texto"
            >
              <AArrowDown size={16} />
            </button>
            <button
              className="header-btn"
              onClick={() => changeFontSize(1)}
              title="Aumentar tamaño de texto"
            >
              <AArrowUp size={16} />
            </button>
            {!isEmptyState && (
              <button
                className="header-btn header-btn-danger"
                onClick={clearHistory}
                title="Eliminar historial de chat"
                disabled={isLoading}
              >
                <Trash2 size={16} />
              </button>
            )}
            <button
              className="header-btn"
              onClick={toggleTheme}
              title={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          position: "relative",
          zIndex: 5,
          overflow: "hidden",
          minHeight: 0,
          width: "100%",
        }}
      >
        {isEmptyState ? (
          /* ========== EMPTY STATE ========== */
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              padding: "0 24px",
              gap: onboardingDone ? 24 : 16,
              width: "100%",
              overflowY: "auto",
              WebkitOverflowScrolling: "touch",
            }}
          >
            {/* Title — héroe editorial (del rediseño) */}
            <div
              className="animate-fade-in animate-fade-in-delay-1"
              style={{ textAlign: "center", width: "100%", marginTop: 12 }}
            >
              <div className="kicker" style={{ marginBottom: 14 }}>
                Homologación de materias
              </div>
              <h1
                style={{
                  fontSize: "clamp(2rem, 5.4vw, 3.4rem)",
                  color: "var(--text-primary)",
                  marginBottom: 8,
                  lineHeight: 1.04,
                }}
              >
                {userName ? (
                  <>Hola, <span style={{ color: "var(--accent)" }}>{userName}</span>.<br />Soy tu guía para homologar.</>
                ) : (
                  <>Hola, soy <span style={{ color: "var(--accent)" }}>CampusBot</span>.<br />Tu guía para homologar.</>
                )}
              </h1>
              <p
                style={{
                  fontSize: "clamp(0.95rem, 2vw, 1.1rem)",
                  color: "var(--text-secondary)",
                  maxWidth: 600,
                  lineHeight: 1.6,
                  margin: "16px auto 0",
                }}
              >
                Te acompaño paso a paso: requisitos, documentos, tipos, plazos, costos
                y casos especiales. Toca un tema para empezar, o escríbeme tu pregunta
                con tus propias palabras.
              </p>
            </div>

            {/* Registration Card (first visit) */}
            {!onboardingDone && mounted && (
              <div className="animate-fade-in animate-fade-in-delay-2">
                <RegistrationCard
                  onComplete={(data: LeadData) => {
                    setOnboardingDone(true);
                    setUserName(data.nombre);
                  }}
                  onSkip={() => setOnboardingDone(true)}
                />
              </div>
            )}

            {/* Input */}
            {onboardingDone && (
              <>
                <div
                  className="animate-fade-in animate-fade-in-delay-2"
                  style={{ width: "100%", maxWidth: 640 }}
                >
                  <ChatInput
                    input={input}
                    handleInputChange={handleInputChange}
                    handleSubmit={handleSubmit}
                    isLoading={isLoading}
                  />
                </div>

                {/* CTAs: guía desde cero (primaria) + dudas puntuales (fantasma) */}
                <div
                  className="animate-fade-in animate-fade-in-delay-3"
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "center",
                    gap: 12,
                    opacity: isLoading ? 0.6 : 1,
                  }}
                >
                  <button
                    className="chip chip-hero"
                    onClick={() =>
                      handleSuggestionClick(
                        "No sé nada sobre homologaciones. Guíame desde cero, paso a paso, hasta entender todo el proceso."
                      )
                    }
                    disabled={isLoading}
                  >
                    <Compass size={18} />
                    No sé nada — guíame desde cero
                  </button>
                  <button
                    className="chip chip-ghost"
                    onClick={() =>
                      handleSuggestionClick(
                        "Tengo dudas puntuales sobre la homologación de materias."
                      )
                    }
                    disabled={isLoading}
                  >
                    <Sparkles size={18} />
                    Tengo dudas puntuales
                  </button>
                </div>

                {/* Suggestion Chips */}
                <div className="animate-fade-in animate-fade-in-delay-3">
                  <SuggestionChips onChipClick={handleSuggestionClick} />
                </div>
              </>
            )}
          </div>
        ) : (
          /* ========== CONVERSATION STATE ========== */
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              minHeight: 0,
              width: "100%",
            }}
          >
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
            <div
              style={{
                padding: "8px 20px 20px",
                flexShrink: 0,
                background: "linear-gradient(to top, var(--bg-primary) 70%, transparent)",
              }}
            >
              <div style={{ maxWidth: 740, margin: "0 auto" }}>
                <ChatInput
                  input={input}
                  handleInputChange={handleInputChange}
                  handleSubmit={handleSubmit}
                  isLoading={isLoading}
                />
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Floating advisor contact button — visible during conversation */}
      {mounted && onboardingDone && !isEmptyState && (
        <a
          href="https://wa.me/593987621218"
          target="_blank"
          rel="noopener noreferrer"
          className="advisor-fab"
          title="Contactar a la Asesora Evelyn Sánchez por WhatsApp"
        >
          <Phone size={16} />
          <span className="advisor-fab-label">Contactar Asesora</span>
        </a>
      )}

      {/* Modal: explicación de los modelos de IA */}
      {showModelInfo && (
        <div
          onClick={() => setShowModelInfo(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
            backdropFilter: "blur(4px)",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "var(--bg-primary)",
              border: "1px solid var(--border-subtle)",
              borderRadius: 16,
              maxWidth: 460,
              width: "100%",
              maxHeight: "85vh",
              overflowY: "auto",
              padding: 20,
              boxShadow: "0 20px 60px rgba(0,0,0,0.35)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
              }}
            >
              <h2 style={{ fontSize: 17, fontWeight: 700, color: "var(--text-primary)" }}>
                ¿Qué modelo elegir?
              </h2>
              <button
                className="header-btn"
                onClick={() => setShowModelInfo(false)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>
            <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 16, lineHeight: 1.5 }}>
              Puedes elegir con qué inteligencia artificial conversar. Todas responden
              en español; cambian en estilo y en dónde se procesan.
            </p>
            {MODEL_INFO.map((m) => (
              <div
                key={m.id}
                style={{
                  border: "1px solid var(--border-subtle)",
                  borderRadius: 12,
                  padding: 12,
                  marginBottom: 10,
                  background: model === m.id ? "var(--header-bg)" : "transparent",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  <strong style={{ fontSize: 14, color: "var(--text-primary)" }}>{m.label}</strong>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 600,
                      padding: "2px 8px",
                      borderRadius: 999,
                      background: "var(--accent)",
                      color: "#fff",
                    }}
                  >
                    {m.tipo}
                  </span>
                </div>
                <p style={{ fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.5, margin: 0 }}>
                  {m.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
