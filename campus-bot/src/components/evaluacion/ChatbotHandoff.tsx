"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import IntervencionTimer from "./IntervencionTimer";

const ESCENARIO = `Imagina la siguiente situacion: has cursado uno o varios semestres en una carrera diferente (o en otra universidad) y ahora quieres homologar esas materias a la carrera de Ingenieria Industrial de la UTI, sede Quito.

Durante los proximos 20 minutos tu tarea es averiguar todo lo necesario para presentar el tramite. Al terminar, se cerrara el chatbot y responderas un test corto sobre lo que aprendiste.

Debes poder responder:
1. Que documentos necesitas presentar
2. Que tipos de homologacion existen y cual aplica a tu caso
3. Cuales son los pasos del proceso, en orden, y a donde acudir
4. Cuanto tiempo demora y cuanto cuesta
5. Que consideraciones especiales existen si tus estudios vienen de una universidad extranjera o si la malla cambio recientemente`;

interface Props {
  participantId: string;
  startedAt: string | null;
  canalB: "web" | "telegram" | "avatar";
}

export default function ChatbotHandoff({ participantId, startedAt, canalB }: Props) {
  const router = useRouter();
  const [iniciado, setIniciado] = useState<boolean>(!!startedAt);
  const [inicioReal, setInicioReal] = useState<string | null>(startedAt);
  const [finalizando, setFinalizando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function iniciar() {
    setError(null);
    try {
      const res = await fetch("/api/evaluacion/intervencion/iniciar", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Error al iniciar.");
        return;
      }
      setInicioReal(data.intervencion_inicio_at);
      setIniciado(true);
      // Abrir el chatbot web en otra pestaña con el participant_id como query param
      if (canalB === "web") {
        window.open(`/?participant_id=${encodeURIComponent(participantId)}`, "_blank", "noopener");
      }
    } catch {
      setError("Error de red.");
    }
  }

  async function finalizar() {
    if (!confirm("Vas a terminar la consulta. Despues responderas el test sin acceso al chatbot. ¿Continuar?")) return;
    setFinalizando(true);
    setError(null);
    try {
      const res = await fetch("/api/evaluacion/intervencion/finalizar", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Error al finalizar.");
        setFinalizando(false);
        return;
      }
      router.push(data.next || "/evaluacion/test");
    } catch {
      setError("Error de red.");
      setFinalizando(false);
    }
  }

  if (!iniciado) {
    return (
      <div style={styles.container}>
        <div style={styles.box}>
          <h1 style={styles.h1}>Bienvenido/a — {participantId}</h1>
          <p style={styles.subtitle}>Grupo B · Consulta con CampusBot</p>
          <h2 style={styles.h2}>Tu tarea</h2>
          <pre style={styles.escenario}>{ESCENARIO}</pre>
          <h2 style={styles.h2}>Como vas a usar el chatbot</h2>
          <ul style={styles.list}>
            <li>Cuando hagas clic en empezar, se abrira el chatbot en una pestaña nueva.</li>
            <li>Puedes preguntar lo que quieras, en lenguaje natural, como si hablaras con alguien.</li>
            <li>El chatbot tiene botones de sugerencia para ayudarte si no sabes por donde empezar.</li>
            <li>Cuando termines, vuelve a esta pestaña y presiona &quot;Terminar consulta&quot;.</li>
          </ul>
          <button onClick={iniciar} style={styles.primaryBtn}>
            Empezar consulta (20 min) y abrir chatbot
          </button>
          {error && <div style={styles.error}>{error}</div>}
        </div>
      </div>
    );
  }

  return (
    <div style={styles.workspace}>
      <IntervencionTimer
        startedAt={inicioReal}
        onComplete={() => {
          if (!finalizando) finalizar();
        }}
      />
      <div style={styles.body}>
        <h2 style={styles.h2}>Consulta en progreso</h2>
        <p style={{ color: "#374151", lineHeight: 1.6 }}>
          La pestaña del chatbot esta abierta. Cuando creas que ya tienes la informacion
          que necesitas, vuelve aqui y presiona el boton de abajo para terminar y pasar al
          test.
        </p>
        {canalB !== "web" && (
          <p style={{ color: "#6b7280", fontSize: 13 }}>
            Estas usando el canal: <strong>{canalB}</strong>. Tus interacciones se registran
            en el sistema con tu identificador <code>{participantId}</code>.
          </p>
        )}
        <div style={{ marginTop: 24 }}>
          <button
            onClick={() => window.open(`/?participant_id=${encodeURIComponent(participantId)}`, "_blank", "noopener")}
            style={styles.secondaryBtn}
          >
            Reabrir el chatbot
          </button>
          <button onClick={finalizar} disabled={finalizando} style={styles.primaryBtn}>
            {finalizando ? "Finalizando..." : "Terminar consulta y pasar al test"}
          </button>
        </div>
        {error && <div style={styles.error}>{error}</div>}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    minHeight: "100vh",
    background: "#f9fafb",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  box: {
    maxWidth: 720,
    background: "#fff",
    border: "1px solid #e5e7eb",
    borderRadius: 12,
    padding: 32,
    fontFamily: "system-ui, -apple-system, sans-serif",
  },
  h1: { fontSize: 24, margin: 0, color: "#111" },
  subtitle: { color: "#6b7280", marginTop: 4, marginBottom: 24, fontSize: 14 },
  h2: { fontSize: 16, margin: "16px 0 8px", color: "#374151" },
  escenario: {
    background: "#f3f4f6",
    border: "1px solid #e5e7eb",
    borderRadius: 8,
    padding: 16,
    fontSize: 13.5,
    lineHeight: 1.6,
    color: "#1f2937",
    whiteSpace: "pre-wrap",
    fontFamily: "system-ui, -apple-system, sans-serif",
    marginBottom: 16,
  },
  list: { color: "#374151", fontSize: 14, lineHeight: 1.7, paddingLeft: 20 },
  primaryBtn: {
    padding: "12px 20px",
    background: "#4f46e5",
    color: "#fff",
    border: "none",
    borderRadius: 6,
    fontSize: 15,
    fontWeight: 600,
    cursor: "pointer",
    marginTop: 16,
    marginRight: 8,
  },
  secondaryBtn: {
    padding: "10px 16px",
    background: "#f3f4f6",
    color: "#111",
    border: "1px solid #d1d5db",
    borderRadius: 6,
    fontSize: 14,
    cursor: "pointer",
    marginRight: 8,
  },
  workspace: {
    display: "flex",
    flexDirection: "column",
    minHeight: "100vh",
    background: "#f9fafb",
  },
  body: {
    maxWidth: 720,
    margin: "0 auto",
    padding: 32,
    fontFamily: "system-ui, -apple-system, sans-serif",
  },
  error: {
    background: "#fee2e2",
    color: "#991b1b",
    padding: 12,
    borderRadius: 6,
    fontSize: 14,
    marginTop: 12,
  },
};
