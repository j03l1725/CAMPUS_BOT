"use client";

import { useState } from "react";
import Link from "next/link";

interface RegistrationCardProps {
  onComplete: (data: LeadData) => void;
  onSkip: () => void;
}

export interface LeadData {
  nombre: string;
  email: string;
  telefono: string;
  carrera_interes: string;
  universidad_origen: string;
}

export default function RegistrationCard({ onComplete, onSkip }: RegistrationCardProps) {
  const [form, setForm] = useState<LeadData>({
    nombre: "",
    email: "",
    telefono: "",
    carrera_interes: "",
    universidad_origen: "",
  });
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = form.nombre.trim() && acceptedPrivacy;

  const handleSubmit = async () => {
    if (!canSubmit || submitting) return;
    setSubmitting(true);

    const sessionId = getOrCreateSessionId();

    // Save to both user_leads (legacy) and chat_sessions (admin panel)
    const leadPayload = {
      session_id: sessionId,
      platform: "web",
      ...form,
      accepted_privacy: acceptedPrivacy,
    };

    await Promise.allSettled([
      fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(leadPayload),
      }),
      fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          messages: [],
          lead_data: { ...form, platform: "web" },
        }),
      }),
    ]);

    sessionStorage.setItem("campusbot-lead", JSON.stringify(form));
    sessionStorage.setItem("campusbot-onboarding", "complete");
    if (form.nombre.trim()) {
      document.cookie = `campusbot-username=${encodeURIComponent(form.nombre.trim())}; path=/; SameSite=Lax; max-age=86400`;
    }
    setSubmitting(false);
    onComplete(form);
  };

  const handleSkip = () => {
    if (!acceptedPrivacy) return;
    sessionStorage.setItem("campusbot-onboarding", "skipped");
    onSkip();
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "10px 14px",
    borderRadius: 10,
    border: "1px solid var(--border-subtle)",
    background: "var(--bg-input)",
    color: "var(--text-primary)",
    fontSize: 14,
    outline: "none",
    transition: "border-color 0.2s",
    fontFamily: "inherit",
  };

  return (
    <div
      style={{
        background: "var(--bg-glass)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        border: "1px solid var(--bg-glass-border)",
        borderRadius: 16,
        padding: "20px 22px",
        maxWidth: 400,
        width: "100%",
        boxShadow: "var(--shadow-md)",
      }}
    >
      <p
        style={{
          fontSize: 15,
          fontWeight: 600,
          color: "var(--text-primary)",
          marginBottom: 4,
        }}
      >
        Para ayudarte mejor
      </p>
      <p
        style={{
          fontSize: 13,
          color: "var(--text-secondary)",
          marginBottom: 16,
          lineHeight: 1.4,
        }}
      >
        Completa tus datos para que podamos darte una atencion personalizada.
      </p>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <input
          type="text"
          placeholder="Tu nombre *"
          value={form.nombre}
          onChange={(e) => setForm({ ...form, nombre: e.target.value })}
          style={inputStyle}
        />
        <input
          type="email"
          placeholder="Correo electronico"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          style={inputStyle}
        />
        <input
          type="tel"
          placeholder="Telefono / WhatsApp"
          value={form.telefono}
          onChange={(e) => setForm({ ...form, telefono: e.target.value })}
          style={inputStyle}
        />
        <select
          value={form.carrera_interes}
          onChange={(e) => setForm({ ...form, carrera_interes: e.target.value })}
          style={{ ...inputStyle, appearance: "auto" }}
        >
          <option value="">Carrera de interes</option>
          <option value="Ingenieria Industrial">Ingenieria Industrial</option>
          <option value="Otra">Otra carrera</option>
        </select>
        <input
          type="text"
          placeholder="Universidad de origen (opcional)"
          value={form.universidad_origen}
          onChange={(e) => setForm({ ...form, universidad_origen: e.target.value })}
          style={inputStyle}
        />
      </div>

      {/* Privacy checkbox */}
      <label
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: 8,
          marginTop: 14,
          fontSize: 12,
          color: "var(--text-tertiary)",
          cursor: "pointer",
          lineHeight: 1.4,
        }}
      >
        <input
          type="checkbox"
          checked={acceptedPrivacy}
          onChange={(e) => setAcceptedPrivacy(e.target.checked)}
          style={{ marginTop: 2, accentColor: "var(--accent)" }}
        />
        <span>
          Acepto la{" "}
          <Link
            href="/privacidad"
            target="_blank"
            style={{ color: "var(--accent)", textDecoration: "underline" }}
          >
            Politica de Privacidad
          </Link>
        </span>
      </label>

      {/* Buttons */}
      <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
        <button
          onClick={handleSubmit}
          disabled={!canSubmit || submitting}
          style={{
            flex: 1,
            padding: "10px 0",
            borderRadius: 10,
            border: "none",
            background: canSubmit ? "var(--accent)" : "var(--bg-secondary)",
            color: canSubmit ? "#fff" : "var(--text-tertiary)",
            fontSize: 14,
            fontWeight: 600,
            cursor: canSubmit ? "pointer" : "not-allowed",
            transition: "all 0.2s",
          }}
        >
          {submitting ? "Guardando..." : "Continuar"}
        </button>
        <button
          onClick={handleSkip}
          disabled={!acceptedPrivacy}
          style={{
            padding: "10px 16px",
            borderRadius: 10,
            border: "1px solid var(--border-subtle)",
            background: "transparent",
            color: acceptedPrivacy ? "var(--text-tertiary)" : "var(--text-placeholder)",
            fontSize: 13,
            cursor: acceptedPrivacy ? "pointer" : "not-allowed",
            opacity: acceptedPrivacy ? 1 : 0.5,
            transition: "all 0.2s",
          }}
        >
          Saltar
        </button>
      </div>
    </div>
  );
}

function getOrCreateSessionId(): string {
  let id = sessionStorage.getItem("campusbot-session-id");
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem("campusbot-session-id", id);
  }
  return id;
}
