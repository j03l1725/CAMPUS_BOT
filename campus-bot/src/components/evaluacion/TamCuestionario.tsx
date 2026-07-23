"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  TAM_ITEMS,
  PREF_ITEMS,
  PREF_OPCIONES,
  PREGUNTA_ABIERTA,
  ESCALA_LIKERT,
  type TamCodigo,
  type PrefCodigo,
} from "@/lib/tam-items";

interface Props {
  participantId: string;
}

export default function TamCuestionario({ participantId }: Props) {
  const router = useRouter();
  const [respuestas, setRespuestas] = useState<Record<string, number>>({});
  const [preferencias, setPreferencias] = useState<Record<string, string>>({});
  const [openResponse, setOpenResponse] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalItems = TAM_ITEMS.length;
  const respondidos = Object.keys(respuestas).length;
  const prefsCompletas = PREF_ITEMS.every((p) => preferencias[p.codigo]);
  const completo = respondidos === totalItems && prefsCompletas;

  function setValor(codigo: TamCodigo, valor: number) {
    setRespuestas((prev) => ({ ...prev, [codigo]: valor }));
  }
  function setPref(codigo: PrefCodigo, valor: string) {
    setPreferencias((prev) => ({ ...prev, [codigo]: valor }));
  }

  async function enviar() {
    if (!completo) {
      setError("Responde todos los ítems y las 3 preguntas de preferencia.");
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch("/api/evaluacion/tam/guardar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          respuestas,
          preferencias,
          open_response: openResponse.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Error al enviar.");
        setEnviando(false);
        return;
      }
      router.push(data.next || "/evaluacion/completado");
    } catch {
      setError("Error de red.");
      setEnviando(false);
    }
  }

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div>
          <h1 style={styles.h1}>Cuestionario final · {participantId}</h1>
          <p style={styles.sub}>Tu opinión sobre CampusBot</p>
        </div>
        <div style={styles.progresoBox}>
          <div style={styles.progresoText}>
            {respondidos} / {totalItems} ítems
          </div>
          <div style={styles.barra}>
            <div
              style={{
                ...styles.barraInner,
                width: `${Math.round((respondidos / totalItems) * 100)}%`,
              }}
            />
          </div>
        </div>
      </header>

      <main style={styles.main}>
        <p style={styles.instrucciones}>
          Para cada afirmación, marca el número que mejor refleje tu opinión. La escala va del 1
          (totalmente en desacuerdo) al 5 (totalmente de acuerdo). No hay respuestas correctas o
          incorrectas — nos interesa tu experiencia real.
        </p>

        <ul style={styles.lista}>
          {TAM_ITEMS.map((item, i) => {
            const valor = respuestas[item.codigo];
            return (
              <li key={item.codigo} style={styles.itemCard}>
                <div style={styles.itemHead}>
                  <span style={styles.codigo}>{item.codigo}</span>
                  <span style={styles.subescala}>{item.subescala}</span>
                  <span style={styles.itemNum}>{i + 1} de {totalItems}</span>
                </div>
                <p style={styles.enunciado}>{item.texto}</p>
                <div style={styles.likert}>
                  {ESCALA_LIKERT.map((opt) => {
                    const sel = valor === opt.valor;
                    return (
                      <button
                        key={opt.valor}
                        type="button"
                        onClick={() => setValor(item.codigo, opt.valor)}
                        style={{
                          ...styles.likertBtn,
                          ...(sel ? styles.likertBtnSel : {}),
                        }}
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

        <section style={styles.openCard}>
          <h2 style={styles.h2}>Comparando los dos canales que usaste</h2>
          {PREF_ITEMS.map((pref) => (
            <div key={pref.codigo} style={{ marginBottom: 14 }}>
              <p style={styles.enunciado}>{pref.texto}</p>
              <div style={styles.prefRow}>
                {PREF_OPCIONES.map((opt) => {
                  const sel = preferencias[pref.codigo] === opt.valor;
                  return (
                    <button
                      key={opt.valor}
                      type="button"
                      onClick={() => setPref(pref.codigo, opt.valor)}
                      style={{
                        ...styles.prefBtn,
                        ...(sel ? styles.likertBtnSel : {}),
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </section>

        <section style={styles.openCard}>
          <h2 style={styles.h2}>Pregunta abierta (opcional)</h2>
          <p style={styles.openTexto}>{PREGUNTA_ABIERTA}</p>
          <textarea
            value={openResponse}
            onChange={(e) => setOpenResponse(e.target.value)}
            rows={5}
            style={styles.textarea}
            placeholder="Escribe tu respuesta aquí..."
          />
        </section>

        <div style={styles.footer}>
          {error && <div style={styles.error}>{error}</div>}
          <button
            type="button"
            onClick={enviar}
            disabled={enviando || !completo}
            style={{
              ...styles.primaryBtn,
              ...(!completo || enviando ? styles.btnDisabled : {}),
            }}
          >
            {enviando ? "Enviando..." : "Enviar y finalizar"}
          </button>
          {!completo && (
            <p style={styles.hint}>
              Responde los {totalItems} ítems y las 3 preguntas de preferencia para poder enviar.
            </p>
          )}
        </div>
      </main>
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
    position: "sticky",
    top: 0,
    zIndex: 10,
  },
  h1: { margin: 0, fontSize: 18 },
  sub: { margin: "2px 0 0", fontSize: 13, color: "#6b7280" },
  progresoBox: { minWidth: 220 },
  progresoText: { fontSize: 12, color: "#374151", marginBottom: 4, textAlign: "right" },
  barra: { height: 8, background: "#e5e7eb", borderRadius: 4, overflow: "hidden" },
  barraInner: { height: "100%", background: "#4f46e5", transition: "width 200ms ease" },
  main: {
    maxWidth: 820,
    margin: "0 auto",
    padding: "24px 16px 48px",
    display: "flex",
    flexDirection: "column",
    gap: 16,
  },
  instrucciones: {
    background: "#eef2ff",
    border: "1px solid #c7d2fe",
    borderRadius: 8,
    padding: 14,
    fontSize: 14,
    color: "#3730a3",
    margin: 0,
  },
  lista: { listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 12 },
  itemCard: {
    background: "#fff",
    border: "1px solid #e5e7eb",
    borderRadius: 12,
    padding: 18,
  },
  itemHead: { display: "flex", gap: 8, alignItems: "center", marginBottom: 8, flexWrap: "wrap" },
  codigo: {
    background: "#4338ca",
    color: "#fff",
    padding: "2px 8px",
    borderRadius: 4,
    fontSize: 11,
    fontWeight: 700,
  },
  subescala: {
    background: "#f3f4f6",
    color: "#374151",
    padding: "2px 8px",
    borderRadius: 4,
    fontSize: 11,
    fontWeight: 600,
  },
  itemNum: { fontSize: 12, color: "#6b7280", marginLeft: "auto" },
  enunciado: { fontSize: 15, lineHeight: 1.5, margin: "8px 0 14px", color: "#1f2937" },
  likert: {
    display: "grid",
    gridTemplateColumns: "repeat(5, 1fr)",
    gap: 6,
  },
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
  prefRow: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 },
  prefBtn: {
    padding: "10px 8px",
    border: "1px solid #d1d5db",
    background: "#fff",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 13,
    fontWeight: 600,
    color: "#374151",
    textAlign: "center",
  },
  openCard: {
    background: "#fff",
    border: "1px solid #e5e7eb",
    borderRadius: 12,
    padding: 18,
  },
  h2: { fontSize: 15, margin: "0 0 8px", color: "#111" },
  openTexto: { fontSize: 14, color: "#374151", margin: "0 0 12px" },
  textarea: {
    width: "100%",
    border: "1px solid #d1d5db",
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    fontFamily: "inherit",
    resize: "vertical",
  },
  footer: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: 8,
    marginTop: 8,
  },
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
  btnDisabled: {
    background: "#9ca3af",
    cursor: "not-allowed",
  },
  hint: { fontSize: 12, color: "#6b7280", margin: 0 },
  error: {
    background: "#fee2e2",
    color: "#991b1b",
    padding: 10,
    borderRadius: 6,
    fontSize: 13,
    width: "100%",
    textAlign: "center",
  },
};
