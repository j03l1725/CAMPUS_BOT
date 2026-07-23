"use client";

import { useCallback, useEffect, useState } from "react";
import { TEST_ITEMS } from "@/lib/evaluacion-items";

interface Response {
  id: number;
  participant_id: string;
  item_number: number;
  dimension: string;
  tipo: "MC" | "VF" | "SITUACIONAL" | "ORDENAMIENTO";
  respuesta: string | null;
  respuesta_parts: unknown | null;
  puntaje: number | null;
  corregido_auto: boolean;
  corregido_por_1: string | null;
  puntaje_eval_1: number | null;
  corregido_por_2: string | null;
  puntaje_eval_2: number | null;
  comentario_correccion: string | null;
}

interface Participant {
  participant_id: string;
  grupo: "A" | "B";
  nombres: string;
  carrera_actual: string;
  estado: string;
}

interface Detail {
  participant: Participant;
  responses: Response[];
}

export default function CorreccionModal({
  participantId, token, onClose,
}: {
  participantId: string; token: string; onClose: () => void;
}) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<number | null>(null);

  const fetchDetail = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/admin/evaluation/participantes/${participantId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const d = await res.json();
      setDetail(d);
    }
    setLoading(false);
  }, [participantId, token]);

  useEffect(() => { fetchDetail(); }, [fetchDetail]);

  const saveItem = async (itemNumber: number, e1: number | null, e2: number | null, comentario: string | null) => {
    setSaving(itemNumber);
    const res = await fetch("/api/admin/evaluation/correccion", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        participant_id: participantId,
        item_number: itemNumber,
        puntaje_eval_1: e1,
        puntaje_eval_2: e2,
        comentario,
      }),
    });
    setSaving(null);
    if (res.ok) fetchDetail();
  };

  const responses = detail?.responses ?? [];
  const responsesByItem = new Map(responses.map((r) => [r.item_number, r]));
  const manualItems = TEST_ITEMS.filter((i) => !i.autoCorregible);
  const agreement = computeAgreement(responses);

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div className="admin-modal-pad" style={modalStyle} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 700, color: "#1f2937", margin: 0 }}>
              {detail?.participant.participant_id ?? participantId}
              {detail && <span style={{ fontSize: 13, color: "#6b7280", fontWeight: 400, marginLeft: 8 }}>
                {detail.participant.nombres} — Grupo {detail.participant.grupo}
              </span>}
            </h2>
            <p style={{ fontSize: 12, color: "#6b7280", margin: "2px 0 0" }}>
              Correccion manual doble evaluador (8 items: VF + Situacional)
            </p>
          </div>
          <button onClick={onClose} style={btnClose}>Cerrar</button>
        </div>

        {loading ? (
          <p style={{ textAlign: "center", padding: 40, color: "#9ca3af" }}>Cargando...</p>
        ) : !detail ? (
          <p style={{ textAlign: "center", padding: 40, color: "#ef4444" }}>No se pudo cargar el participante.</p>
        ) : (
          <>
            {/* Agreement metrics */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 10, marginBottom: 16 }}>
              <Metric label="Items doble-corregidos" value={`${agreement.n}/${manualItems.length}`} color="#6366f1" />
              <Metric label="Concordancia exacta" value={agreement.n > 0 ? `${(agreement.exactPct).toFixed(0)}%` : "—"} color="#10b981" />
              <Metric label="Kappa ponderada" value={agreement.n >= 2 ? agreement.kappa.toFixed(2) : "—"}
                color={agreement.kappa >= 0.6 ? "#10b981" : agreement.kappa >= 0.4 ? "#d97706" : "#ef4444"} />
              <Metric label="Dif. media abs" value={agreement.n > 0 ? agreement.meanAbsDiff.toFixed(2) : "—"} color="#6b7280" />
            </div>

            {/* Auto items (read-only) */}
            <Section title="Items auto-corregidos (MC + Ordenamiento)">
              <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
              <table style={{ ...tableStyle, minWidth: 600 }}>
                <thead>
                  <tr>
                    <th style={thStyle}>Item</th>
                    <th style={thStyle}>Tipo</th>
                    <th style={thStyle}>Dim</th>
                    <th style={thStyle}>Respuesta</th>
                    <th style={thStyle}>Puntaje</th>
                  </tr>
                </thead>
                <tbody>
                  {TEST_ITEMS.filter((i) => i.autoCorregible).map((i) => {
                    const r = responsesByItem.get(i.number);
                    return (
                      <tr key={i.number} style={trStyle}>
                        <td style={{ ...tdStyle, fontWeight: 600 }}>{i.number}</td>
                        <td style={tdStyle}>{i.tipo}</td>
                        <td style={tdStyle}>{i.dimension}</td>
                        <td style={{ ...tdStyle, fontSize: 11, maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis" }}>
                          {r?.respuesta ?? "—"}
                        </td>
                        <td style={{ ...tdStyle, fontWeight: 600, color: r?.puntaje === 5 ? "#10b981" : r?.puntaje === 0 ? "#ef4444" : "#6b7280" }}>
                          {r?.puntaje ?? "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </Section>

            {/* Manual items (editable) */}
            <Section title="Items de correccion manual (editable)">
              <p style={{ fontSize: 11, color: "#6b7280", marginBottom: 8 }}>
                Puntaje entre 0 y 5. Si ambos evaluadores corrigen, el puntaje final es el promedio.
              </p>
              <RubricReference />
              <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
              <table style={{ ...tableStyle, minWidth: 780 }}>
                <thead>
                  <tr>
                    <th style={thStyle}>#</th>
                    <th style={thStyle}>Tipo</th>
                    <th style={thStyle}>Dim</th>
                    <th style={thStyle}>Enunciado / Respuesta</th>
                    <th style={thStyle}>E1</th>
                    <th style={thStyle}>E2</th>
                    <th style={thStyle}>Final</th>
                    <th style={thStyle}></th>
                  </tr>
                </thead>
                <tbody>
                  {manualItems.map((item) => (
                    <ManualRow
                      key={item.number}
                      item={item}
                      response={responsesByItem.get(item.number)}
                      saving={saving === item.number}
                      onSave={(e1, e2, c) => saveItem(item.number, e1, e2, c)}
                      participantId={participantId}
                      token={token}
                    />
                  ))}
                </tbody>
              </table>
              </div>
            </Section>
          </>
        )}
      </div>
    </div>
  );
}

function ManualRow({
  item, response, onSave, saving, participantId, token,
}: {
  item: { number: number; tipo: string; dimension: string; enunciado: string };
  response: Response | undefined;
  onSave: (e1: number | null, e2: number | null, comentario: string | null) => void;
  saving: boolean;
  participantId: string;
  token: string;
}) {
  const [e1, setE1] = useState<string>(response?.puntaje_eval_1?.toString() ?? "");
  const [e2, setE2] = useState<string>(response?.puntaje_eval_2?.toString() ?? "");
  const [comentario, setComentario] = useState<string>(response?.comentario_correccion ?? "");
  const [expanded, setExpanded] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<{ score: number; reasoning: string; model: string } | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const requestAISuggestion = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/admin/evaluation/sugerencia-ia", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ participant_id: participantId, item_number: item.number }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error ?? `Error ${res.status}`);
      } else {
        setAiResult({
          score: data.suggested_score,
          reasoning: data.reasoning ?? "",
          model: data.model,
        });
      }
    } catch (e) {
      setAiError(e instanceof Error ? e.message : "Error de red");
    } finally {
      setAiLoading(false);
    }
  };

  useEffect(() => {
    setE1(response?.puntaje_eval_1?.toString() ?? "");
    setE2(response?.puntaje_eval_2?.toString() ?? "");
    setComentario(response?.comentario_correccion ?? "");
  }, [response]);

  const parse = (v: string): number | null => {
    if (v === "") return null;
    const n = Number(v);
    if (Number.isNaN(n)) return null;
    return Math.max(0, Math.min(5, n));
  };

  const final = response?.puntaje;
  return (
    <>
      <tr style={trStyle}>
        <td style={{ ...tdStyle, fontWeight: 600 }}>{item.number}</td>
        <td style={tdStyle}>{item.tipo}</td>
        <td style={tdStyle}>{item.dimension}</td>
        <td style={{ ...tdStyle, maxWidth: 320 }}>
          <button onClick={() => setExpanded(!expanded)} style={btnLinkStyle}>
            {expanded ? "Ocultar" : "Ver enunciado y respuesta"}
          </button>
        </td>
        <td style={tdStyle}>
          <input type="number" step="0.5" min={0} max={5} value={e1}
            onChange={(e) => setE1(e.target.value)} style={scoreInputStyle} />
          {response?.corregido_por_1 && (
            <div style={{ fontSize: 9, color: "#9ca3af" }}>{response.corregido_por_1.split("@")[0]}</div>
          )}
        </td>
        <td style={tdStyle}>
          <input type="number" step="0.5" min={0} max={5} value={e2}
            onChange={(e) => setE2(e.target.value)} style={scoreInputStyle} />
          {response?.corregido_por_2 && (
            <div style={{ fontSize: 9, color: "#9ca3af" }}>{response.corregido_por_2.split("@")[0]}</div>
          )}
        </td>
        <td style={{ ...tdStyle, fontWeight: 700, color: final === 5 ? "#10b981" : final === 0 ? "#ef4444" : "#374151" }}>
          {final != null ? Number(final).toFixed(1) : "—"}
        </td>
        <td style={tdStyle}>
          <button onClick={() => onSave(parse(e1), parse(e2), comentario || null)}
            disabled={saving} style={{ ...btnSmallStyle, opacity: saving ? 0.6 : 1 }}>
            {saving ? "..." : "Guardar"}
          </button>
        </td>
      </tr>
      {expanded && (
        <tr style={{ background: "#f8fbff" }}>
          <td colSpan={8} style={{ padding: 14 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }} className="correccion-expanded-grid">
              <div>
                <div style={{ fontSize: 12, color: "#1e3a8a", marginBottom: 6, fontWeight: 700 }}>
                  Enunciado
                </div>
                <div style={{ fontSize: 12, color: "#374151", background: "#fff", padding: 10, borderRadius: 8, border: "1px solid #dbeafe", lineHeight: 1.5 }}>
                  {item.enunciado}
                </div>
                <div style={{ fontSize: 12, color: "#1e3a8a", marginBottom: 6, fontWeight: 700, marginTop: 12 }}>
                  Respuesta del participante
                </div>
                <div style={{ fontSize: 12, color: "#374151", background: "#fff", padding: 10, borderRadius: 8, border: "1px solid #dbeafe", whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
                  {response?.respuesta || <em style={{ color: "#9ca3af" }}>Sin respuesta</em>}
                </div>
              </div>
              <div>
                <RubricForType tipo={item.tipo} />
                <div style={{ marginTop: 12 }}>
                  <div style={{ fontSize: 11, color: "#1e3a8a", fontWeight: 700, marginBottom: 6 }}>
                    Selector rapido de puntaje
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <div>
                      <div style={{ fontSize: 10, color: "#6b7280", marginBottom: 4 }}>Evaluador 1</div>
                      <QuickScorePicker value={e1} onPick={(v) => setE1(v)} />
                    </div>
                    <div>
                      <div style={{ fontSize: 10, color: "#6b7280", marginBottom: 4 }}>Evaluador 2</div>
                      <QuickScorePicker value={e2} onPick={(v) => setE2(v)} />
                    </div>
                  </div>
                </div>
                <AISuggestionPanel
                  loading={aiLoading}
                  error={aiError}
                  result={aiResult}
                  onRequest={requestAISuggestion}
                  onApplyToE1={(v) => setE1(String(v))}
                  onApplyToE2={(v) => setE2(String(v))}
                />
                <div style={{ marginTop: 12 }}>
                  <label style={{ fontSize: 11, fontWeight: 700, color: "#1e3a8a" }}>Comentario (opcional)</label>
                  <textarea value={comentario} onChange={(e) => setComentario(e.target.value)}
                    rows={2}
                    placeholder="Nota para el otro evaluador o justificacion del puntaje"
                    style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #dbeafe", fontSize: 12, outline: "none", width: "100%", boxSizing: "border-box", resize: "vertical", fontFamily: "inherit", color: "#374151", marginTop: 4 }} />
                </div>
              </div>
            </div>
            <style>{`
              @media (max-width: 720px) {
                .correccion-expanded-grid { grid-template-columns: 1fr !important; }
              }
            `}</style>
          </td>
        </tr>
      )}
    </>
  );
}

/**
 * Panel colapsable con ambas rubricas al inicio de la seccion manual.
 * Se mantiene abierto por defecto la primera vez (localStorage).
 */
function RubricReference() {
  const [open, setOpen] = useState(true);
  return (
    <div style={{
      marginBottom: 12, background: "#f0f7ff", border: "1px solid #dbeafe",
      borderRadius: 10, overflow: "hidden",
    }}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        style={{
          width: "100%", padding: "10px 14px", background: "#eff6ff", border: "none",
          textAlign: "left", cursor: "pointer", fontSize: 12, fontWeight: 700,
          color: "#1e3a8a", display: "flex", alignItems: "center", justifyContent: "space-between",
          fontFamily: "inherit",
        }}
      >
        <span>📋 Rubrica de correccion (0-5 pts) — {open ? "ocultar" : "ver"}</span>
        <span style={{ fontSize: 10, color: "#2563eb" }}>{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div style={{ padding: 14, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }} className="rubric-grid">
          <RubricCardVF />
          <RubricCardSituacional />
          <style>{`
            @media (max-width: 720px) {
              .rubric-grid { grid-template-columns: 1fr !important; }
            }
          `}</style>
        </div>
      )}
    </div>
  );
}

/**
 * Dentro de la fila expandida muestra solo la rubrica aplicable al tipo del item.
 */
function RubricForType({ tipo }: { tipo: string }) {
  if (tipo === "VF") return <RubricCardVF compact />;
  if (tipo === "SITUACIONAL" || tipo === "ORDENAMIENTO") return <RubricCardSituacional compact />;
  return null;
}

function RubricCardVF({ compact }: { compact?: boolean } = {}) {
  const rows: Array<[string, string, string]> = [
    ["5", "V/F correcto + justificacion que cita hecho correcto del documento", "#10b981"],
    ["3-4", "V/F correcto + justificacion parcial o general", "#22c55e"],
    ["2", "Solo V/F correcto, sin justificacion valida", "#f59e0b"],
    ["1", "V/F incorrecto pero justificacion muestra alguna comprension", "#f97316"],
    ["0", "V/F incorrecto y justificacion ausente/contradictoria", "#ef4444"],
  ];
  return (
    <div style={{ background: "#fff", borderRadius: 8, border: "1px solid #dbeafe", padding: compact ? 10 : 12 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: "#1e3a8a", marginBottom: 4 }}>
        V/F con justificacion
      </div>
      <div style={{ fontSize: 10, color: "#6b7280", marginBottom: 8 }}>
        Base: 2 pts V/F + 3 pts justificacion (max 5)
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {rows.map(([pts, desc, color]) => (
          <div key={pts} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 11 }}>
            <span style={{
              minWidth: 28, textAlign: "center", background: color, color: "#fff",
              borderRadius: 5, padding: "2px 6px", fontWeight: 700, fontSize: 10,
            }}>{pts}</span>
            <span style={{ color: "#374151", lineHeight: 1.4 }}>{desc}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function RubricCardSituacional({ compact }: { compact?: boolean } = {}) {
  const rows: Array<[string, string, string]> = [
    ["5", "Decision correcta + razonamiento alineado con la normativa", "#10b981"],
    ["3-4", "Decision correcta pero razonamiento debil o incompleto", "#22c55e"],
    ["1-2", "Decision parcialmente correcta", "#f59e0b"],
    ["0", "Decision incorrecta", "#ef4444"],
  ];
  return (
    <div style={{ background: "#fff", borderRadius: 8, border: "1px solid #dbeafe", padding: compact ? 10 : 12 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: "#1e3a8a", marginBottom: 4 }}>
        Situacional / ordenamiento
      </div>
      <div style={{ fontSize: 10, color: "#6b7280", marginBottom: 8 }}>
        Rubrica holistica 0-5
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {rows.map(([pts, desc, color]) => (
          <div key={pts} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 11 }}>
            <span style={{
              minWidth: 28, textAlign: "center", background: color, color: "#fff",
              borderRadius: 5, padding: "2px 6px", fontWeight: 700, fontSize: 10,
            }}>{pts}</span>
            <span style={{ color: "#374151", lineHeight: 1.4 }}>{desc}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function QuickScorePicker({ value, onPick }: { value: string; onPick: (v: string) => void }) {
  const current = value === "" ? null : Number(value);
  const scores: Array<{ v: number; color: string }> = [
    { v: 0, color: "#ef4444" },
    { v: 1, color: "#f97316" },
    { v: 2, color: "#f59e0b" },
    { v: 3, color: "#facc15" },
    { v: 4, color: "#22c55e" },
    { v: 5, color: "#10b981" },
  ];
  return (
    <div style={{ display: "flex", gap: 3 }}>
      {scores.map(({ v, color }) => {
        const active = current !== null && Math.round(current) === v;
        return (
          <button
            key={v}
            type="button"
            onClick={() => onPick(String(v))}
            style={{
              width: 28, height: 28, borderRadius: 6,
              border: active ? `2px solid ${color}` : "1px solid #dbeafe",
              background: active ? color : "#fff",
              color: active ? "#fff" : color,
              fontWeight: 700, fontSize: 12, cursor: "pointer", fontFamily: "inherit",
              transition: "all 0.1s",
            }}
          >
            {v}
          </button>
        );
      })}
    </div>
  );
}

function AISuggestionPanel({
  loading, error, result, onRequest, onApplyToE1, onApplyToE2,
}: {
  loading: boolean;
  error: string | null;
  result: { score: number; reasoning: string; model: string } | null;
  onRequest: () => void;
  onApplyToE1: (v: number) => void;
  onApplyToE2: (v: number) => void;
}) {
  return (
    <div style={{
      marginTop: 12, background: "#faf5ff", border: "1px solid #e9d5ff",
      borderRadius: 8, padding: 10,
    }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: "#3730a3" }}>
          Sugerencia IA (asistencia — no sustituye al evaluador)
        </div>
        <button
          type="button"
          onClick={onRequest}
          disabled={loading}
          style={{
            padding: "4px 10px", borderRadius: 6, border: "1px solid #c084fc",
            background: loading ? "#e0e7ff" : "#6366f1", color: loading ? "#3730a3" : "#fff",
            fontSize: 11, fontWeight: 700, cursor: loading ? "default" : "pointer",
            fontFamily: "inherit", opacity: loading ? 0.7 : 1,
          }}
        >
          {loading ? "Consultando modelo..." : result ? "Regenerar" : "Generar sugerencia"}
        </button>
      </div>

      {error && (
        <div style={{ marginTop: 8, fontSize: 11, color: "#b91c1c", background: "#fef2f2", padding: 8, borderRadius: 6, border: "1px solid #fecaca" }}>
          {error}
        </div>
      )}

      {result && (
        <div style={{ marginTop: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{
              background: "#7e22ce", color: "#fff", padding: "4px 10px",
              borderRadius: 6, fontWeight: 800, fontSize: 14,
            }}>
              {result.score} / 5
            </span>
            <span style={{ fontSize: 10, color: "#3730a3" }}>
              Modelo: <strong>{result.model}</strong>
            </span>
            <button
              type="button"
              onClick={() => onApplyToE1(result.score)}
              style={btnApplyStyle}
            >
              Aplicar a E1
            </button>
            <button
              type="button"
              onClick={() => onApplyToE2(result.score)}
              style={btnApplyStyle}
            >
              Aplicar a E2
            </button>
          </div>
          {result.reasoning && (
            <div style={{
              marginTop: 8, fontSize: 11, color: "#4b5563", background: "#fff",
              padding: 8, borderRadius: 6, border: "1px solid #e9d5ff", lineHeight: 1.5,
            }}>
              <span style={{ fontWeight: 700, color: "#3730a3" }}>Razonamiento:</span> {result.reasoning}
            </div>
          )}
          <div style={{ marginTop: 6, fontSize: 10, color: "#6b7280", fontStyle: "italic" }}>
            Esta sugerencia es solo una ayuda. El puntaje final lo deciden los evaluadores humanos segun la rubrica.
          </div>
        </div>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <h3 style={{ fontSize: 13, fontWeight: 700, color: "#1f2937", margin: "0 0 8px" }}>{title}</h3>
      {children}
    </div>
  );
}

function Metric({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ background: "#f9fafb", borderRadius: 8, padding: "10px 12px", textAlign: "center", border: "1px solid #e5e7eb" }}>
      <div style={{ fontSize: 18, fontWeight: 800, color }}>{value}</div>
      <div style={{ fontSize: 10, color: "#6b7280", marginTop: 2 }}>{label}</div>
    </div>
  );
}

/**
 * Metricas de acuerdo entre evaluador 1 y 2 sobre los items manuales con
 * ambos puntajes presentes. Usa quadratic weighted kappa sobre escala 0..5.
 */
function computeAgreement(responses: Response[]) {
  const paired = responses.filter(
    (r) => r.puntaje_eval_1 != null && r.puntaje_eval_2 != null
  );
  const n = paired.length;
  if (n === 0) {
    return { n: 0, exactPct: 0, kappa: 0, meanAbsDiff: 0 };
  }

  const exact = paired.filter((r) => Number(r.puntaje_eval_1) === Number(r.puntaje_eval_2)).length;
  const meanAbsDiff =
    paired.reduce((s, r) => s + Math.abs(Number(r.puntaje_eval_1) - Number(r.puntaje_eval_2)), 0) / n;

  // Quadratic weighted kappa on scale 0..5 (bin to integers)
  const cats = [0, 1, 2, 3, 4, 5];
  const K = cats.length;
  const round = (v: number) => Math.max(0, Math.min(5, Math.round(v)));
  const e1Arr = paired.map((r) => round(Number(r.puntaje_eval_1)));
  const e2Arr = paired.map((r) => round(Number(r.puntaje_eval_2)));

  const observed = Array.from({ length: K }, () => Array(K).fill(0));
  for (let i = 0; i < n; i++) observed[e1Arr[i]][e2Arr[i]]++;

  const hist1 = Array(K).fill(0);
  const hist2 = Array(K).fill(0);
  for (let i = 0; i < n; i++) {
    hist1[e1Arr[i]]++;
    hist2[e2Arr[i]]++;
  }

  const w = (i: number, j: number) => ((i - j) * (i - j)) / ((K - 1) * (K - 1));
  let num = 0, den = 0;
  for (let i = 0; i < K; i++) {
    for (let j = 0; j < K; j++) {
      const expected = (hist1[i] * hist2[j]) / n;
      num += w(i, j) * observed[i][j];
      den += w(i, j) * expected;
    }
  }
  const kappa = den === 0 ? 1 : 1 - num / den;

  return {
    n,
    exactPct: (exact / n) * 100,
    kappa,
    meanAbsDiff,
  };
}

const overlayStyle: React.CSSProperties = {
  position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)",
  display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000,
  padding: 16,
};
const modalStyle: React.CSSProperties = {
  background: "#fff", borderRadius: 14, padding: 20, width: "100%",
  maxWidth: 1100, maxHeight: "92vh", overflowY: "auto",
  WebkitOverflowScrolling: "touch",
  boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
};
const tableStyle: React.CSSProperties = {
  width: "100%", borderCollapse: "collapse", background: "#fff",
  borderRadius: 8, overflow: "hidden", border: "1px solid #e5e7eb",
};
const thStyle: React.CSSProperties = {
  textAlign: "left", padding: "8px 10px", fontSize: 10, fontWeight: 600,
  color: "#9ca3af", textTransform: "uppercase", letterSpacing: "0.5px",
  borderBottom: "1px solid #f3f4f6", background: "#fafafa",
};
const trStyle: React.CSSProperties = { borderBottom: "1px solid #f3f4f6" };
const tdStyle: React.CSSProperties = { padding: "8px 10px", fontSize: 12, color: "#374151", verticalAlign: "middle" };
const btnClose: React.CSSProperties = {
  padding: "6px 14px", borderRadius: 6, border: "1px solid #e5e7eb",
  background: "#fff", color: "#6b7280", fontSize: 12, cursor: "pointer",
  fontFamily: "inherit",
};
const btnSmallStyle: React.CSSProperties = {
  padding: "4px 10px", borderRadius: 5, border: "1px solid #c7d2fe",
  background: "#eef2ff", color: "#4338ca", fontSize: 11, cursor: "pointer",
  fontFamily: "inherit", fontWeight: 600,
};
const btnLinkStyle: React.CSSProperties = {
  background: "transparent", border: "none", color: "#6366f1",
  fontSize: 11, cursor: "pointer", fontFamily: "inherit", padding: 0,
  textDecoration: "underline",
};
const scoreInputStyle: React.CSSProperties = {
  padding: "4px 6px", borderRadius: 5, border: "1px solid #e5e7eb",
  fontSize: 12, outline: "none", width: 56, fontFamily: "inherit",
};
const btnApplyStyle: React.CSSProperties = {
  padding: "3px 8px", borderRadius: 5, border: "1px solid #c084fc",
  background: "#f3e8ff", color: "#3730a3", fontSize: 10, fontWeight: 700,
  cursor: "pointer", fontFamily: "inherit",
};
