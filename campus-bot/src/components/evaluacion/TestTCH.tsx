"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { TEST_ITEMS } from "@/lib/evaluacion-items";
import TestItem from "./TestItem";

interface RespuestaLocal {
  respuesta?: string;
  respuesta_parts?: unknown;
  saved?: boolean;
}

type Respuestas = Record<number, RespuestaLocal>;

interface Props {
  participantId: string;
  /** Respuestas pre-cargadas (para reanudar). */
  initial: Respuestas;
}

export default function TestTCH({ participantId, initial }: Props) {
  const router = useRouter();
  const [idx, setIdx] = useState(0);
  const [respuestas, setRespuestas] = useState<Respuestas>(initial);
  const [savingItem, setSavingItem] = useState(false);
  const [finalizando, setFinalizando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const item = TEST_ITEMS[idx];
  const total = TEST_ITEMS.length;
  const respondidos = Object.keys(respuestas).filter(
    (n) => respuestas[Number(n)]?.respuesta !== undefined ||
           respuestas[Number(n)]?.respuesta_parts !== undefined
  ).length;
  const progreso = Math.round((respondidos / total) * 100);

  // Auto-guardar la respuesta del item actual cuando cambia (debounce 600ms).
  useEffect(() => {
    const r = respuestas[item.number];
    if (!r || (r.respuesta === undefined && r.respuesta_parts === undefined)) return;
    if (r.saved) return;
    const t = setTimeout(() => {
      void guardar(item.number, r);
    }, 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [respuestas[item.number]?.respuesta, respuestas[item.number]?.respuesta_parts]);

  function actualizarRespuesta(num: number, r: RespuestaLocal) {
    setRespuestas((prev) => ({
      ...prev,
      [num]: { ...r, saved: false },
    }));
  }

  async function guardar(num: number, r: RespuestaLocal) {
    setSavingItem(true);
    setError(null);
    try {
      const res = await fetch("/api/evaluacion/test/responder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          item_number: num,
          respuesta: r.respuesta,
          respuesta_parts: r.respuesta_parts,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Error al guardar la respuesta.");
      } else {
        setRespuestas((prev) => ({ ...prev, [num]: { ...prev[num], saved: true } }));
      }
    } catch {
      setError("Error de red al guardar.");
    } finally {
      setSavingItem(false);
    }
  }

  async function siguiente() {
    const r = respuestas[item.number];
    if (r && !r.saved) await guardar(item.number, r);
    if (idx < total - 1) setIdx(idx + 1);
  }

  function anterior() {
    if (idx > 0) setIdx(idx - 1);
  }

  async function finalizar() {
    if (respondidos < total) {
      const ok = confirm(
        `Has respondido ${respondidos} de ${total} items. ¿Seguro que quieres finalizar el test? Los items no respondidos quedan en blanco.`
      );
      if (!ok) return;
    } else {
      const ok = confirm("Vas a finalizar el test. Despues no podras modificar respuestas. ¿Continuar?");
      if (!ok) return;
    }
    setFinalizando(true);
    setError(null);
    try {
      const r = respuestas[item.number];
      if (r && !r.saved) await guardar(item.number, r);
      const res = await fetch("/api/evaluacion/test/finalizar", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Error al finalizar.");
        setFinalizando(false);
        return;
      }
      router.push(data.next || "/evaluacion/tam");
    } catch {
      setError("Error de red.");
      setFinalizando(false);
    }
  }

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div>
          <h1 style={styles.h1}>Test TC-H · {participantId}</h1>
          <p style={styles.sub}>Conocimiento sobre homologacion de materias</p>
        </div>
        <div style={styles.progresoBox}>
          <div style={styles.progresoText}>
            {respondidos} / {total} items respondidos
          </div>
          <div style={styles.barra}>
            <div style={{ ...styles.barraInner, width: `${progreso}%` }} />
          </div>
        </div>
      </header>

      <main style={styles.main}>
        <TestItem
          key={item.number}
          item={item}
          initial={respuestas[item.number]}
          onChange={(r) => actualizarRespuesta(item.number, r)}
        />

        <div style={styles.statusRow}>
          {savingItem && <span style={styles.guardando}>Guardando...</span>}
          {!savingItem && respuestas[item.number]?.saved && (
            <span style={styles.guardado}>Guardado</span>
          )}
          {error && <span style={styles.error}>{error}</span>}
        </div>

        <nav style={styles.nav}>
          <button
            type="button"
            onClick={anterior}
            disabled={idx === 0}
            style={styles.secondaryBtn}
          >
            ← Anterior
          </button>

          <div style={styles.centerNav}>
            <Mapa
              total={total}
              actual={idx}
              respuestas={respuestas}
              onJump={(i) => setIdx(i)}
            />
          </div>

          {idx < total - 1 ? (
            <button type="button" onClick={siguiente} style={styles.primaryBtn}>
              Siguiente →
            </button>
          ) : (
            <button
              type="button"
              onClick={finalizar}
              disabled={finalizando}
              style={{ ...styles.primaryBtn, background: "#16a34a" }}
            >
              {finalizando ? "Finalizando..." : "Finalizar test"}
            </button>
          )}
        </nav>
      </main>
    </div>
  );
}

function Mapa({
  total,
  actual,
  respuestas,
  onJump,
}: {
  total: number;
  actual: number;
  respuestas: Respuestas;
  onJump: (i: number) => void;
}) {
  return (
    <div style={mapaStyles.wrap}>
      {Array.from({ length: total }).map((_, i) => {
        const num = TEST_ITEMS[i].number;
        const r = respuestas[num];
        const respondido = r?.respuesta !== undefined || r?.respuesta_parts !== undefined;
        const isActual = i === actual;
        return (
          <button
            key={num}
            type="button"
            onClick={() => onJump(i)}
            style={{
              ...mapaStyles.dot,
              ...(respondido ? mapaStyles.dotRespondido : {}),
              ...(isActual ? mapaStyles.dotActual : {}),
            }}
            aria-label={`Ir al item ${num}`}
            title={`Item ${num}${respondido ? " (respondido)" : ""}`}
          >
            {num}
          </button>
        );
      })}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#f9fafb",
    fontFamily: "system-ui, -apple-system, sans-serif",
    color: "#111",
  },
  header: {
    background: "#fff",
    borderBottom: "1px solid #e5e7eb",
    padding: "16px 24px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 24,
    flexWrap: "wrap",
  },
  h1: { margin: 0, fontSize: 18 },
  sub: { margin: "2px 0 0", fontSize: 13, color: "#6b7280" },
  progresoBox: { minWidth: 220 },
  progresoText: { fontSize: 12, color: "#374151", marginBottom: 4, textAlign: "right" },
  barra: {
    height: 8,
    background: "#e5e7eb",
    borderRadius: 4,
    overflow: "hidden",
  },
  barraInner: {
    height: "100%",
    background: "#4f46e5",
    transition: "width 200ms ease",
  },
  main: {
    maxWidth: 820,
    margin: "0 auto",
    padding: "24px 16px 48px",
    display: "flex",
    flexDirection: "column",
    gap: 16,
  },
  statusRow: {
    minHeight: 20,
    display: "flex",
    gap: 16,
    alignItems: "center",
    fontSize: 13,
  },
  guardando: { color: "#6b7280" },
  guardado: { color: "#15803d" },
  error: { color: "#991b1b" },
  nav: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 16,
    flexWrap: "wrap",
    marginTop: 8,
  },
  centerNav: { flex: 1, display: "flex", justifyContent: "center" },
  primaryBtn: {
    padding: "10px 18px",
    background: "#4f46e5",
    color: "#fff",
    border: "none",
    borderRadius: 6,
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
  },
  secondaryBtn: {
    padding: "10px 18px",
    background: "#fff",
    color: "#374151",
    border: "1px solid #d1d5db",
    borderRadius: 6,
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
  },
};

const mapaStyles: Record<string, React.CSSProperties> = {
  wrap: {
    display: "flex",
    flexWrap: "wrap",
    gap: 6,
    justifyContent: "center",
    maxWidth: 480,
  },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 6,
    border: "1px solid #d1d5db",
    background: "#fff",
    cursor: "pointer",
    fontSize: 12,
    color: "#6b7280",
    fontWeight: 600,
  },
  dotRespondido: {
    background: "#dcfce7",
    borderColor: "#86efac",
    color: "#15803d",
  },
  dotActual: {
    borderColor: "#4f46e5",
    boxShadow: "0 0 0 2px rgba(79, 70, 229,0.2)",
    color: "#4338ca",
  },
};
