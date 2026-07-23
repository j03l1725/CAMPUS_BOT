"use client";

import { FormEvent, useRef, useEffect, KeyboardEvent } from "react";
import { ArrowUp, Mic, MicOff } from "lucide-react";

interface ChatInputProps {
  input: string;
  handleInputChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  handleSubmit: (e: FormEvent<HTMLFormElement>) => void;
  isLoading: boolean;
  isListening?: boolean;
  onMicToggle?: () => void;
  disabled?: boolean;
  disabledMessage?: string;
}

export default function ChatInput({
  input,
  handleInputChange,
  handleSubmit,
  isLoading,
  isListening = false,
  onMicToggle,
  disabled = false,
  disabledMessage,
}: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = Math.min(el.scrollHeight, 160) + "px";
    }
  }, [input]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (input.trim() && !isLoading) {
        const form = e.currentTarget.closest("form");
        form?.requestSubmit();
      }
    }
  };

  return (
    <form
      id="chat-form"
      onSubmit={handleSubmit}
      className="glass-input"
      style={{
        display: "flex",
        flexDirection: "column",
        padding: "12px 16px",
        gap: 8,
        opacity: disabled ? 0.5 : 1,
        pointerEvents: disabled ? "none" : "auto",
        transition: "opacity 0.3s ease",
      }}
    >
      <textarea
        ref={textareaRef}
        value={input}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        placeholder={disabled && disabledMessage ? disabledMessage : isListening ? "Escuchando... habla ahora" : "Escribe tu consulta o usa el micrófono"}
        disabled={isLoading || disabled}
        rows={1}
        style={{
          background: "transparent",
          border: "none",
          outline: "none",
          resize: "none",
          color: "var(--text-primary)",
          fontSize: 15,
          lineHeight: 1.5,
          fontFamily: "inherit",
          width: "100%",
          maxHeight: 160,
        }}
      />

      {/* Listening indicator */}
      {isListening && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            fontSize: 12,
            color: "#ef4444",
            fontWeight: 500,
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: "#ef4444",
              animation: "pulse 1.5s ease-in-out infinite",
            }}
          />
          Escuchando... haz clic en el micrófono para detener
        </div>
      )}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "flex-end",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {/* Microphone button */}
          {onMicToggle && (
            <button
              type="button"
              onClick={onMicToggle}
              aria-label={isListening ? "Detener micrófono" : "Activar micrófono"}
              title={isListening ? "Detener grabación" : "Hablar con el asistente"}
              style={{
                width: 36,
                height: 36,
                borderRadius: 12,
                border: "none",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: isListening
                  ? "rgba(239, 68, 68, 0.2)"
                  : "var(--accent-soft)",
                color: isListening ? "#ef4444" : "var(--text-tertiary)",
                transition: "all 0.25s ease",
                animation: isListening ? "pulse 1.5s ease-in-out infinite" : "none",
              }}
            >
              {isListening ? <MicOff size={18} /> : <Mic size={18} />}
            </button>
          )}

          {/* Send button */}
          <button
            type="submit"
            disabled={Boolean(!input.trim() || isLoading)}
            suppressHydrationWarning
            aria-label="Enviar mensaje"
            style={{
              width: 36,
              height: 36,
              borderRadius: 12,
              border: "none",
              cursor: input.trim() && !isLoading ? "pointer" : "default",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background:
                input.trim() && !isLoading
                  ? "var(--accent)"
                  : "var(--accent-soft)",
              color:
                input.trim() && !isLoading
                  ? "#ffffff"
                  : "var(--text-tertiary)",
              transition: "all 0.25s ease",
              transform: input.trim() && !isLoading ? "scale(1)" : "scale(0.95)",
            }}
          >
            <ArrowUp size={18} />
          </button>
        </div>
      </div>
    </form>
  );
}
