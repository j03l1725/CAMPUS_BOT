"use client";

import Link from "next/link";

interface AvatarInfoCardProps {
  onAccept: () => void;
}

export default function AvatarInfoCard({ onAccept }: AvatarInfoCardProps) {
  return (
    <div
      style={{
        background: "var(--bg-glass)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        border: "1px solid var(--bg-glass-border)",
        borderRadius: 14,
        padding: "16px 20px",
        maxWidth: 380,
        width: "100%",
        boxShadow: "var(--shadow-md)",
      }}
    >
      <p
        style={{
          fontSize: 14,
          fontWeight: 600,
          color: "var(--text-primary)",
          marginBottom: 6,
        }}
      >
        Bienvenido al asistente con voz
      </p>
      <p
        style={{
          fontSize: 12,
          color: "var(--text-secondary)",
          lineHeight: 1.5,
          marginBottom: 6,
        }}
      >
        Amel te dara respuestas rapidas y conversacionales. Si necesitas informacion mas detallada, usa el{" "}
        <Link href="/" style={{ color: "var(--accent)", textDecoration: "underline" }}>
          ChatBot de texto
        </Link>{" "}
        o nuestro bot de Telegram <strong>@campusbot_uti_bot</strong>.
      </p>
      <p
        style={{
          fontSize: 11,
          color: "var(--text-tertiary)",
          lineHeight: 1.4,
          marginBottom: 12,
        }}
      >
        Al continuar, aceptas nuestra{" "}
        <Link
          href="/privacidad"
          target="_blank"
          style={{ color: "var(--accent)", textDecoration: "underline" }}
        >
          Politica de Privacidad
        </Link>
        . Las conversaciones pueden ser usadas de forma anonima para mejorar el servicio.
      </p>
      <button
        onClick={() => {
          sessionStorage.setItem("campusbot-avatar-privacy", "accepted");
          onAccept();
        }}
        style={{
          width: "100%",
          padding: "9px 0",
          borderRadius: 10,
          border: "none",
          background: "var(--accent)",
          color: "#fff",
          fontSize: 13,
          fontWeight: 600,
          cursor: "pointer",
          transition: "opacity 0.2s",
        }}
      >
        Entendido, continuar
      </button>
    </div>
  );
}
