"use client";

import { useState } from "react";
import type { TestItem as TestItemType } from "@/lib/evaluacion-items";

interface Respuesta {
  respuesta?: string;
  respuesta_parts?: unknown;
}

interface Props {
  item: TestItemType;
  initial?: Respuesta;
  onChange: (r: Respuesta) => void;
}

export default function TestItem({ item, initial, onChange }: Props) {
  const [respuesta, setRespuesta] = useState<string>(initial?.respuesta ?? "");
  const [orden, setOrden] = useState<number[]>(() => {
    if (item.tipo === "ORDENAMIENTO" && Array.isArray(initial?.respuesta_parts)) {
      return (initial!.respuesta_parts as unknown[]).map((n) => Number(n));
    }
    return [];
  });

  function setMC(letra: string) {
    setRespuesta(letra);
    onChange({ respuesta: letra });
  }

  function setVF(valor: "V" | "F") {
    const concat = `${valor}|${justificacion}`;
    setRespuesta(concat);
    onChange({ respuesta: concat });
  }

  const [vfValor, justificacion] = (() => {
    const parts = respuesta.split("|");
    return [parts[0] as "" | "V" | "F", parts.slice(1).join("|")];
  })();

  function setVFJustificacion(j: string) {
    const concat = `${vfValor || ""}|${j}`;
    setRespuesta(concat);
    onChange({ respuesta: concat });
  }

  function setSituacional(texto: string) {
    setRespuesta(texto);
    onChange({ respuesta: texto });
  }

  function moverOrden(idx: number, dir: -1 | 1) {
    if (item.tipo !== "ORDENAMIENTO") return;
    const lista = orden.length === item.pasos.length
      ? [...orden]
      : item.pasos.map((_, i) => i + 1);
    const j = idx + dir;
    if (j < 0 || j >= lista.length) return;
    [lista[idx], lista[j]] = [lista[j], lista[idx]];
    setOrden(lista);
    onChange({ respuesta_parts: lista });
  }

  return (
    <div style={styles.itemCard}>
      <div style={styles.itemHeader}>
        <span style={styles.itemBadge}>{item.dimension}</span>
        <span style={styles.itemNum}>Item {item.number} de 20</span>
        <span style={styles.itemTipo}>{labelTipo(item.tipo)}</span>
      </div>
      <p style={styles.enunciado}>{item.enunciado}</p>

      {item.tipo === "MC" && (
        <div style={styles.opciones}>
          {item.opciones.map((op) => {
            const sel = respuesta === op.letra;
            return (
              <button
                key={op.letra}
                type="button"
                onClick={() => setMC(op.letra)}
                style={{
                  ...styles.opcion,
                  ...(sel ? styles.opcionSel : {}),
                }}
              >
                <span style={styles.letra}>{op.letra.toUpperCase()})</span> {op.texto}
              </button>
            );
          })}
        </div>
      )}

      {item.tipo === "VF" && (
        <div>
          <div style={styles.vfRow}>
            <button
              type="button"
              onClick={() => setVF("V")}
              style={{ ...styles.vfBtn, ...(vfValor === "V" ? styles.vfBtnSel : {}) }}
            >
              Verdadero
            </button>
            <button
              type="button"
              onClick={() => setVF("F")}
              style={{ ...styles.vfBtn, ...(vfValor === "F" ? styles.vfBtnSel : {}) }}
            >
              Falso
            </button>
          </div>
          <label style={styles.label}>Justificacion (breve):</label>
          <textarea
            value={justificacion}
            onChange={(e) => setVFJustificacion(e.target.value)}
            rows={3}
            style={styles.textarea}
            placeholder="Explica por que en una o dos frases..."
          />
        </div>
      )}

      {item.tipo === "SITUACIONAL" && (
        <div>
          <label style={styles.label}>Tu respuesta:</label>
          <textarea
            value={respuesta}
            onChange={(e) => setSituacional(e.target.value)}
            rows={5}
            style={styles.textarea}
            placeholder="Describe tu respuesta al caso planteado..."
          />
        </div>
      )}

      {item.tipo === "ORDENAMIENTO" && (
        <div>
          <p style={styles.hint}>Usa las flechas para reordenar los pasos:</p>
          <ol style={styles.ordenList}>
            {(orden.length === item.pasos.length
              ? orden
              : item.pasos.map((_, i) => i + 1)
            ).map((pasoIdx, i) => (
              <li key={i} style={styles.ordenItem}>
                <span style={styles.ordenNum}>{i + 1}.</span>
                <span style={styles.ordenTexto}>{item.pasos[pasoIdx - 1]}</span>
                <span style={styles.ordenBtns}>
                  <button
                    type="button"
                    onClick={() => moverOrden(i, -1)}
                    disabled={i === 0}
                    style={styles.flecha}
                    aria-label="Subir"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => moverOrden(i, 1)}
                    disabled={i === item.pasos.length - 1}
                    style={styles.flecha}
                    aria-label="Bajar"
                  >
                    ↓
                  </button>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

function labelTipo(t: string) {
  switch (t) {
    case "MC":
      return "Opcion multiple";
    case "VF":
      return "Verdadero / Falso";
    case "SITUACIONAL":
      return "Caso situacional";
    case "ORDENAMIENTO":
      return "Ordenamiento";
    default:
      return t;
  }
}

const styles: Record<string, React.CSSProperties> = {
  itemCard: {
    background: "#fff",
    border: "1px solid #e5e7eb",
    borderRadius: 12,
    padding: 24,
  },
  itemHeader: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
    flexWrap: "wrap",
  },
  itemBadge: {
    background: "#4338ca",
    color: "#fff",
    padding: "2px 8px",
    borderRadius: 4,
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: 0.4,
  },
  itemNum: { fontSize: 13, color: "#6b7280" },
  itemTipo: {
    fontSize: 12,
    color: "#374151",
    background: "#f3f4f6",
    padding: "2px 8px",
    borderRadius: 4,
  },
  enunciado: {
    fontSize: 16,
    lineHeight: 1.6,
    color: "#111",
    margin: "8px 0 20px",
  },
  opciones: { display: "flex", flexDirection: "column", gap: 10 },
  opcion: {
    textAlign: "left",
    padding: "12px 14px",
    border: "1px solid #d1d5db",
    background: "#fff",
    borderRadius: 8,
    cursor: "pointer",
    fontSize: 14.5,
    color: "#1f2937",
  },
  opcionSel: {
    borderColor: "#4f46e5",
    background: "#eef2ff",
    boxShadow: "0 0 0 2px rgba(79, 70, 229,0.15)",
  },
  letra: { fontWeight: 700, marginRight: 6, color: "#4f46e5" },
  vfRow: { display: "flex", gap: 12, marginBottom: 16 },
  vfBtn: {
    padding: "10px 22px",
    border: "1px solid #d1d5db",
    background: "#fff",
    borderRadius: 8,
    cursor: "pointer",
    fontSize: 14,
    fontWeight: 600,
    color: "#374151",
  },
  vfBtnSel: {
    borderColor: "#4f46e5",
    background: "#eef2ff",
    color: "#4338ca",
  },
  label: {
    display: "block",
    fontSize: 13,
    fontWeight: 600,
    color: "#374151",
    marginBottom: 6,
  },
  textarea: {
    width: "100%",
    border: "1px solid #d1d5db",
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    fontFamily: "inherit",
    resize: "vertical",
  },
  hint: { fontSize: 13, color: "#6b7280", marginBottom: 8 },
  ordenList: { listStyle: "none", padding: 0, margin: 0 },
  ordenItem: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "10px 12px",
    border: "1px solid #e5e7eb",
    borderRadius: 8,
    marginBottom: 8,
    background: "#fff",
  },
  ordenNum: { fontWeight: 700, color: "#4f46e5", minWidth: 24 },
  ordenTexto: { flex: 1, fontSize: 14, color: "#1f2937" },
  ordenBtns: { display: "flex", gap: 4 },
  flecha: {
    width: 32,
    height: 32,
    border: "1px solid #d1d5db",
    background: "#fff",
    borderRadius: 6,
    cursor: "pointer",
    fontSize: 16,
    color: "#374151",
  },
};
