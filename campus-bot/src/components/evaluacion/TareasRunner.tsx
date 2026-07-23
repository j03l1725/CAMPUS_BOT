"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  TAREAS,
  TAREAS_TOTAL,
  canalDeTarea,
  type Canal,
  type OrdenContrabalance,
  type TareaEval,
} from "@/lib/eval-tareas";

interface Props {
  participantId: string;
  orden: OrdenContrabalance;
  doneIds: string[];
}

const PDF_PATH = "/instructivos/instructivo-homologacion.pdf";

function fmt(seg: number): string {
  const m = Math.floor(seg / 60);
  const s = seg % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function TareasRunner({ participantId, orden, doneIds }: Props) {
  const router = useRouter();

  // Tareas pendientes, en orden T1..T4.
  const pendientes = useMemo(
    () => TAREAS.filter((t) => !doneIds.includes(t.id)),
    [doneIds],
  );

  const [idx, setIdx] = useState(0);
  const tarea = pendientes[idx];

  if (!tarea) {
    return (
      <div style={styles.page}>
        <div style={styles.centerCard}>
          <p>Ya completaste las tareas.</p>
          <button style={styles.primaryBtn} onClick={() => router.push("/evaluacion/sus")}>
            Continuar
          </button>
        </div>
      </div>
    );
  }

  const canal = canalDeTarea(orden, tarea.id);
  const numero = TAREAS_TOTAL - pendientes.length + idx + 1;

  return (
    <TareaPaso
      key={tarea.id}
      participantId={participantId}
      tarea={tarea}
      canal={canal}
      numero={numero}
      onCompleto={() => router.push("/evaluacion/sus")}
      onAvanzar={() => setIdx((i) => i + 1)}
    />
  );
}

interface PasoProps {
  participantId: string;
  tarea: TareaEval;
  canal: Canal;
  numero: number;
  onCompleto: () => void;
  onAvanzar: () => void;
}

function TareaPaso({ participantId, tarea, canal, numero, onCompleto, onAvanzar }: PasoProps) {
  const [respuesta, setRespuesta] = useState("");
  const [segundos, setSegundos] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startRef = useRef<number>(0);

  // Cronómetro: arranca al montar el paso (componente remontado por tarea).
  useEffect(() => {
    startRef.current = Date.now();
    const iv = setInterval(() => {
      setSegundos(Math.floor((Date.now() - startRef.current) / 1000));
    }, 1000);
    return () => clearInterval(iv);
  }, []);

  async function enviar() {
    if (!respuesta.trim()) {
      setError("Escribe tu respuesta antes de continuar.");
      return;
    }
    setEnviando(true);
    setError(null);
    const tiempo = (Date.now() - startRef.current) / 1000;
    try {
      const res = await fetch("/api/evaluacion/tareas/responder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tarea_id: tarea.id, tiempo_seg: tiempo, respuesta }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Error al guardar.");
        setEnviando(false);
        return;
      }
      if (data.completo) onCompleto();
      else onAvanzar();
    } catch {
      setError("Error de red.");
      setEnviando(false);
    }
  }

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div>
          <h1 style={styles.h1}>Tarea {numero} de {TAREAS_TOTAL} · {participantId}</h1>
          <p style={styles.sub}>
            Canal asignado: <strong>{canal === "pdf" ? "Instructivo PDF" : "CampusBot"}</strong>
          </p>
        </div>
        <div style={styles.timer} aria-label="cronómetro">⏱ {fmt(segundos)}</div>
      </header>

      <div style={styles.taskBar}>
        <span style={styles.taskBadge}>{tarea.id}</span>
        <p style={styles.enunciado}>{tarea.enunciado}</p>
      </div>

      <div style={styles.split}>
        <div style={styles.viewer}>
          {canal === "pdf" ? (
            <iframe title="Instructivo PDF" src={PDF_PATH} style={styles.iframe} />
          ) : (
            <iframe title="CampusBot" src="/" style={styles.iframe} />
          )}
        </div>

        <div style={styles.answerPane}>
          <label style={styles.answerLabel}>Tu respuesta</label>
          <textarea
            value={respuesta}
            onChange={(e) => setRespuesta(e.target.value)}
            rows={8}
            style={styles.textarea}
            placeholder={
              canal === "pdf"
                ? "Busca la respuesta en el instructivo y escríbela aquí…"
                : "Pregúntale a CampusBot y escribe aquí la respuesta que obtuviste…"
            }
          />
          {error && <div style={styles.error}>{error}</div>}
          <button
            type="button"
            onClick={enviar}
            disabled={enviando}
            style={{ ...styles.primaryBtn, ...(enviando ? styles.btnDisabled : {}) }}
          >
            {enviando ? "Guardando…" : "Enviar respuesta y continuar"}
          </button>
          <p style={styles.hint}>
            El tiempo corre desde que ves la tarea hasta que envías. Responde con lo que
            encuentres; no hay penalización.
          </p>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#f3f4f6",
    fontFamily: "system-ui, -apple-system, sans-serif",
    color: "#111",
    display: "flex",
    flexDirection: "column",
  },
  header: {
    background: "#fff",
    borderBottom: "1px solid #e5e7eb",
    padding: "12px 20px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 16,
    flexWrap: "wrap",
  },
  h1: { margin: 0, fontSize: 16 },
  sub: { margin: "2px 0 0", fontSize: 13, color: "#6b7280" },
  timer: {
    fontSize: 20,
    fontWeight: 800,
    color: "#4338ca",
    fontVariantNumeric: "tabular-nums",
    background: "#eef2ff",
    padding: "6px 14px",
    borderRadius: 999,
  },
  taskBar: {
    display: "flex",
    gap: 10,
    alignItems: "center",
    padding: "12px 20px",
    background: "#eef2ff",
    borderBottom: "1px solid #c7d2fe",
  },
  taskBadge: {
    background: "#4338ca",
    color: "#fff",
    padding: "4px 10px",
    borderRadius: 6,
    fontSize: 12,
    fontWeight: 700,
  },
  enunciado: { margin: 0, fontSize: 15, fontWeight: 600, color: "#3730a3" },
  split: {
    flex: 1,
    display: "grid",
    gridTemplateColumns: "1.4fr 1fr",
    gap: 12,
    padding: 12,
    minHeight: 0,
  },
  viewer: {
    background: "#fff",
    border: "1px solid #e5e7eb",
    borderRadius: 12,
    overflow: "hidden",
    minHeight: 480,
  },
  iframe: { width: "100%", height: "100%", minHeight: 480, border: "none" },
  answerPane: {
    background: "#fff",
    border: "1px solid #e5e7eb",
    borderRadius: 12,
    padding: 16,
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  answerLabel: { fontSize: 13, fontWeight: 700, color: "#374151" },
  textarea: {
    width: "100%",
    border: "1px solid #d1d5db",
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    fontFamily: "inherit",
    resize: "vertical",
  },
  primaryBtn: {
    padding: "12px 18px",
    background: "#16a34a",
    color: "#fff",
    border: "none",
    borderRadius: 8,
    fontSize: 15,
    fontWeight: 700,
    cursor: "pointer",
  },
  btnDisabled: { background: "#9ca3af", cursor: "not-allowed" },
  hint: { fontSize: 12, color: "#6b7280", margin: 0 },
  error: {
    background: "#fee2e2",
    color: "#991b1b",
    padding: 8,
    borderRadius: 6,
    fontSize: 13,
    textAlign: "center",
  },
  centerCard: {
    margin: "80px auto",
    background: "#fff",
    padding: 28,
    borderRadius: 12,
    border: "1px solid #e5e7eb",
    textAlign: "center",
    display: "flex",
    flexDirection: "column",
    gap: 14,
    maxWidth: 360,
  },
};
