"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SUS_ITEMS, SUS_ESCALA } from "@/lib/sus-items";

interface Props {
  participantId: string;
}

export default function SusCuestionario({ participantId }: Props) {
  const router = useRouter();
  const [respuestas, setRespuestas] = useState<Record<number, number>>({});
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const total = SUS_ITEMS.length;
  const respondidos = Object.keys(respuestas).length;
  const completo = respondidos === total;

  function setValor(numero: number, valor: number) {
    setRespuestas((prev) => ({ ...prev, [numero]: valor }));
  }

  async function enviar() {
    if (!completo) {
      setError(`Faltan ${total - respondidos} ítems por responder.`);
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch("/api/evaluacion/sus/guardar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ respuestas }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Error al enviar.");
        setEnviando(false);
        return;
      }
      router.push(data.next || "/evaluacion/tam");
    } catch {
      setError("Error de red.");
      setEnviando(false);
    }
  }

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div>
          <h1 style={styles.h1}>Usabilidad de CampusBot · {participantId}</h1>
          <p style={styles.sub}>10 afirmaciones cortas sobre tu experiencia</p>
        </div>
        <div style={styles.progresoBox}>
          <div style={styles.progresoText}>{respondidos} / {total}</div>
          <div style={styles.barra}>
            <div style={{ ...styles.barraInner, width: `${(respondidos / total) * 100}%` }} />
          </div>
        </div>
      </header>

      <main style={styles.main}>
        <p style={styles.instrucciones}>
          Marca qué tan de acuerdo estás con cada afirmación sobre CampusBot (1 = totalmente en
          desacuerdo, 5 = totalmente de acuerdo). Responde rápido, según tu primera impresión.
        </p>

        <ul style={styles.lista}>
          {SUS_ITEMS.map((item) => {
            const valor = respuestas[item.numero];
            return (
              <li key={item.numero} style={styles.itemCard}>
                <p style={styles.enunciado}>
                  <span style={styles.numero}>{item.numero}.</span> {item.texto}
                </p>
                <div style={styles.likert}>
                  {SUS_ESCALA.map((opt) => {
                    const sel = valor === opt.valor;
                    return (
                      <button
                        key={opt.valor}
                        type="button"
                        onClick={() => setValor(item.numero, opt.valor)}
                        style={{ ...styles.likertBtn, ...(sel ? styles.likertBtnSel : {}) }}
                        title={opt.label}
                      >
                        <span style={styles.likertNum}>{opt.valor}</span>
                        <span style={styles.likertLabel}>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>

        <div style={styles.footer}>
          {error && <div style={styles.error}>{error}</div>}
          <button
            type="button"
            onClick={enviar}
            disabled={enviando || !completo}
            style={{ ...styles.primaryBtn, ...(!completo || enviando ? styles.btnDisabled : {}) }}
          >
            {enviando ? "Enviando…" : "Continuar"}
          </button>
        </div>
      </main>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: { minHeight: "100vh", background: "#f9fafb", fontFamily: "system-ui, sans-serif", color: "#111" },
  header: {
    background: "#fff",
    borderBottom: "1px solid #e5e7eb",
    padding: "16px 24px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 24,
    flexWrap: "wrap",
    position: "sticky",
    top: 0,
    zIndex: 10,
  },
  h1: { margin: 0, fontSize: 18 },
  sub: { margin: "2px 0 0", fontSize: 13, color: "#6b7280" },
  progresoBox: { minWidth: 180 },
  progresoText: { fontSize: 12, color: "#374151", marginBottom: 4, textAlign: "right" },
  barra: { height: 8, background: "#e5e7eb", borderRadius: 4, overflow: "hidden" },
  barraInner: { height: "100%", background: "#4f46e5", transition: "width 200ms ease" },
  main: { maxWidth: 760, margin: "0 auto", padding: "24px 16px 48px", display: "flex", flexDirection: "column", gap: 14 },
  instrucciones: {
    background: "#eef2ff",
    border: "1px solid #c7d2fe",
    borderRadius: 8,
    padding: 14,
    fontSize: 14,
    color: "#3730a3",
    margin: 0,
  },
  lista: { listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 },
  itemCard: { background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 16 },
  enunciado: { fontSize: 15, lineHeight: 1.5, margin: "0 0 12px", color: "#1f2937" },
  numero: { fontWeight: 800, color: "#4338ca" },
  likert: { display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6 },
  likertBtn: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 4,
    padding: "8px 4px",
    border: "1px solid #d1d5db",
    background: "#fff",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 11,
    color: "#374151",
    textAlign: "center",
  },
  likertBtnSel: {
    borderColor: "#4f46e5",
    background: "#eef2ff",
    color: "#4338ca",
    boxShadow: "0 0 0 2px rgba(79, 70, 229,0.15)",
  },
  likertNum: { fontWeight: 700, fontSize: 16 },
  likertLabel: { fontSize: 10, lineHeight: 1.2 },
  footer: { display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8, marginTop: 8 },
  primaryBtn: {
    padding: "12px 22px",
    background: "#16a34a",
    color: "#fff",
    border: "none",
    borderRadius: 6,
    fontSize: 15,
    fontWeight: 700,
    cursor: "pointer",
  },
  btnDisabled: { background: "#9ca3af", cursor: "not-allowed" },
  error: { background: "#fee2e2", color: "#991b1b", padding: 10, borderRadius: 6, fontSize: 13, width: "100%", textAlign: "center" },
};
