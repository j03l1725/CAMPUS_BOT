"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import IntervencionTimer from "./IntervencionTimer";

const ESCENARIO = `Imagina la siguiente situacion: has cursado uno o varios semestres en una carrera diferente (o en otra universidad) y ahora quieres homologar esas materias a la carrera de Ingenieria Industrial de la UTI, sede Quito.

Durante los proximos 20 minutos tu tarea es averiguar todo lo necesario para presentar el tramite. Al terminar, se retira el instructivo y responderas un test corto sobre lo que aprendiste.

Debes poder responder:
1. Que documentos necesitas presentar
2. Que tipos de homologacion existen y cual aplica a tu caso
3. Cuales son los pasos del proceso, en orden, y a donde acudir
4. Cuanto tiempo demora y cuanto cuesta
5. Que consideraciones especiales existen si tus estudios vienen de una universidad extranjera o si la malla cambio recientemente`;

interface Props {
  participantId: string;
  startedAt: string | null;
  /** Ruta al PDF instructivo en /public. */
  pdfPath?: string;
}

export default function InstructivoViewer({
  participantId,
  startedAt,
  pdfPath = "/instructivos/instructivo-homologacion.pdf",
}: Props) {
  const router = useRouter();
  const [iniciado, setIniciado] = useState<boolean>(!!startedAt);
  const [inicioReal, setInicioReal] = useState<string | null>(startedAt);
  const [finalizando, setFinalizando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Si ya esta iniciado al montar, no llamar al endpoint de nuevo.
  useEffect(() => {
    if (!iniciado) return;
  }, [iniciado]);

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
    } catch {
      setError("Error de red.");
    }
  }

  async function finalizar() {
    if (!confirm("Vas a terminar la consulta. Despues responderas el test sin acceso al instructivo. ¿Continuar?")) return;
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
        <div style={styles.escenarioBox}>
          <h1 style={styles.h1}>Bienvenido/a — {participantId}</h1>
          <p style={styles.subtitle}>Grupo A · Consulta con instructivo PDF</p>
          <h2 style={styles.h2}>Tu tarea</h2>
          <pre style={styles.escenario}>{ESCENARIO}</pre>
          <button onClick={iniciar} style={styles.primaryBtn}>
            Empezar consulta (20 min)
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
          // Auto-finalizar cuando se acaba el tiempo
          if (!finalizando) finalizar();
        }}
      />
      <div style={styles.pdfWrap}>
        <object
          data={pdfPath}
          type="application/pdf"
          style={{ width: "100%", height: "100%", border: 0 }}
        >
          <div style={{ padding: 24, textAlign: "center" }}>
            <p>El visor PDF no esta disponible en este navegador.</p>
            <a href={pdfPath} target="_blank" rel="noreferrer">
              Abrir el instructivo en una pestaña nueva
            </a>
          </div>
        </object>
      </div>
      <div style={styles.bottomBar}>
        <span style={{ color: "#6b7280", fontSize: 13 }}>
          Cuando creas que ya entendiste el proceso, finaliza para pasar al test.
        </span>
        <button onClick={finalizar} disabled={finalizando} style={styles.primaryBtn}>
          {finalizando ? "Finalizando..." : "Terminar consulta y pasar al test"}
        </button>
      </div>
      {error && <div style={{ ...styles.error, margin: 16 }}>{error}</div>}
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
  escenarioBox: {
    maxWidth: 720,
    background: "#fff",
    border: "1px solid #e5e7eb",
    borderRadius: 12,
    padding: 32,
    fontFamily: "system-ui, -apple-system, sans-serif",
  },
  h1: { fontSize: 24, margin: 0, color: "#111" },
  subtitle: { color: "#6b7280", marginTop: 4, marginBottom: 24, fontSize: 14 },
  h2: { fontSize: 16, margin: "0 0 8px", color: "#374151" },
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
    marginBottom: 24,
  },
  primaryBtn: {
    padding: "12px 20px",
    background: "#4f46e5",
    color: "#fff",
    border: "none",
    borderRadius: 6,
    fontSize: 15,
    fontWeight: 600,
    cursor: "pointer",
  },
  workspace: {
    display: "flex",
    flexDirection: "column",
    height: "100vh",
    background: "#f9fafb",
  },
  pdfWrap: {
    flex: 1,
    background: "#fff",
    borderTop: "1px solid #e5e7eb",
    borderBottom: "1px solid #e5e7eb",
    overflow: "hidden",
  },
  bottomBar: {
    padding: "12px 20px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    background: "#fff",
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
