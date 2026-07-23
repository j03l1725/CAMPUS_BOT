"use client";

import { useCallback, useEffect, useState } from "react";
import CorreccionModal from "./CorreccionModal";

interface Participant {
  id: number;
  participant_id: string;
  grupo: "A" | "B";
  nombres: string;
  cedula: string;
  correo: string;
  carrera_actual: string;
  semestre: number;
  universidad_origen: string;
  canal_b: string | null;
  estado: "registrado" | "intervencion" | "test" | "tam" | "completado" | "abandonado";
  registrado_at: string | null;
  intervencion_inicio_at: string | null;
  intervencion_fin_at: string | null;
  test_fin_at: string | null;
  tam_fin_at: string | null;
  respuestas_dadas: number;
  respuestas_total: number;
  items_manuales_pendientes: number;
  items_corregidos: number;
  test_score: number | null;
  tam_completo: boolean;
}

const ESTADOS: Array<{ value: string; label: string; color: string }> = [
  { value: "registrado", label: "Registrado", color: "#6366f1" },
  { value: "intervencion", label: "Intervencion", color: "#f59e0b" },
  { value: "test", label: "Test", color: "#3b82f6" },
  { value: "tam", label: "TAM", color: "#4f46e5" },
  { value: "completado", label: "Completado", color: "#10b981" },
  { value: "abandonado", label: "Abandonado", color: "#ef4444" },
];

export default function ParticipantesPanel({ token }: { token: string }) {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [loading, setLoading] = useState(true);
  const [grupo, setGrupo] = useState<string>("all");
  const [estado, setEstado] = useState<string>("all");
  const [carrera, setCarrera] = useState<string>("all");
  const [q, setQ] = useState("");
  const [corrigiendo, setCorrigiendo] = useState<string | null>(null);
  const [simulando, setSimulando] = useState(false);
  const [nA, setNA] = useState("15");
  const [nB, setNB] = useState("15");

  const fetchData = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (grupo !== "all") params.set("grupo", grupo);
    if (estado !== "all") params.set("estado", estado);
    if (carrera !== "all") params.set("carrera", carrera);
    if (q) params.set("q", q);
    const res = await fetch(`/api/admin/evaluation/participantes?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setParticipants(data.participants || []);
    }
    setLoading(false);
  }, [token, grupo, estado, carrera, q]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const exportar = (tipo: string) => {
    const url = `/api/admin/evaluation/exportar?tipo=${tipo}&token=${encodeURIComponent(token)}`;
    window.open(url, "_blank");
  };

  const simular = async () => {
    setSimulando(true);
    const res = await fetch("/api/admin/evaluation/simular", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ n_a: Number(nA) || 0, n_b: Number(nB) || 0 }),
    });
    setSimulando(false);
    if (res.ok) {
      const d = await res.json();
      alert(`Simulacion creada: ${d.creados?.grupo_a} en A y ${d.creados?.grupo_b} en B (${d.test_rows} respuestas).`);
      fetchData();
    } else {
      const err = await res.json().catch(() => ({}));
      alert("Error: " + (err.error || res.statusText));
    }
  };

  const limpiarSim = async () => {
    if (!confirm("Eliminar TODOS los participantes simulados (SIM-*)?")) return;
    setSimulando(true);
    const res = await fetch("/api/admin/evaluation/simular", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    setSimulando(false);
    if (res.ok) {
      const d = await res.json();
      alert(`Eliminados: ${d.eliminados}`);
      fetchData();
    }
  };

  const carreras = Array.from(new Set(participants.map((p) => p.carrera_actual))).sort();

  const groupA = participants.filter((p) => p.grupo === "A").length;
  const groupB = participants.filter((p) => p.grupo === "B").length;
  const completados = participants.filter((p) => p.estado === "completado").length;
  const pendientesCorreccion = participants.reduce((s, p) => s + p.items_manuales_pendientes, 0);

  return (
    <div className="admin-panel-pad" style={{ padding: "16px 24px" }}>
      {/* KPIs */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: 10, marginBottom: 16 }}>
        <Card label="Total" value={participants.length} color="#374151" />
        <Card label="Grupo A (PDFs)" value={groupA} color="#2563eb" />
        <Card label="Grupo B (Chatbot)" value={groupB} color="#4f46e5" />
        <Card label="Completados" value={completados} color="#10b981" />
        <Card label="Items pendientes correccion" value={pendientesCorreccion} color={pendientesCorreccion > 0 ? "#ef4444" : "#10b981"} />
      </div>

      {/* Filtros */}
      <div style={cardStyle}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 12 }}>
          <Select label="Grupo" value={grupo} onChange={setGrupo}
            options={[{ value: "all", label: "Todos" }, { value: "A", label: "A (PDFs)" }, { value: "B", label: "B (Chatbot)" }]} />
          <Select label="Estado" value={estado} onChange={setEstado}
            options={[{ value: "all", label: "Todos" }, ...ESTADOS.map((e) => ({ value: e.value, label: e.label }))]} />
          <Select label="Carrera" value={carrera} onChange={setCarrera}
            options={[{ value: "all", label: "Todas" }, ...carreras.map((c) => ({ value: c, label: c }))]} />
          <div style={{ flex: 1, minWidth: 180 }}>
            <label style={lblStyle}>Buscar</label>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ID, nombre, cedula, correo"
              style={{ ...inputStyle, width: "100%", boxSizing: "border-box" }} />
          </div>
          <button onClick={fetchData} style={btnStyle}>Refrescar</button>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button onClick={() => exportar("participantes")} style={btnExport}>Exportar Participantes CSV</button>
          <button onClick={() => exportar("respuestas")} style={btnExport}>Exportar Respuestas CSV</button>
          <button onClick={() => exportar("resultados")} style={btnExport}>Exportar Resultados CSV</button>
          <button onClick={() => exportar("notas")} style={btnExport}>Exportar Notas CSV</button>
        </div>

        <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px dashed #e5e7eb", display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
            <div>
              <label style={lblStyle}>N Grupo A</label>
              <input type="number" value={nA} onChange={(e) => setNA(e.target.value)}
                style={{ ...inputStyle, width: 70 }} min={0} max={100} />
            </div>
            <div>
              <label style={lblStyle}>N Grupo B</label>
              <input type="number" value={nB} onChange={(e) => setNB(e.target.value)}
                style={{ ...inputStyle, width: 70 }} min={0} max={100} />
            </div>
          </div>
          <button onClick={simular} disabled={simulando}
            style={{ ...btnStyle, background: "#fef3c7", borderColor: "#fde68a", color: "#92400e", opacity: simulando ? 0.6 : 1 }}>
            {simulando ? "Generando..." : "Generar datos simulados"}
          </button>
          <button onClick={limpiarSim} disabled={simulando}
            style={{ ...btnStyle, background: "#fee2e2", borderColor: "#fecaca", color: "#b91c1c", opacity: simulando ? 0.6 : 1 }}>
            Limpiar simulados
          </button>
          <span style={{ fontSize: 11, color: "#92400e" }}>
            Los simulados llevan prefijo <code>SIM-</code> y se distinguen de los reales (<code>P-</code>).
          </span>
        </div>
      </div>

      {/* Tabla */}
      <div style={{ ...cardStyle, marginTop: 16, overflowX: "auto", WebkitOverflowScrolling: "touch", padding: 8 }}>
        {loading ? (
          <p style={{ textAlign: "center", color: "#9ca3af", padding: 20 }}>Cargando...</p>
        ) : participants.length === 0 ? (
          <p style={{ textAlign: "center", color: "#9ca3af", padding: 20 }}>Sin participantes con estos filtros.</p>
        ) : (
          <table style={{ ...tableStyle, minWidth: 900 }}>
            <thead>
              <tr>
                <th style={thStyle}>ID</th>
                <th style={thStyle}>Grupo</th>
                <th style={thStyle}>Nombres</th>
                <th style={thStyle}>Carrera</th>
                <th style={thStyle}>Sem</th>
                <th style={thStyle}>Estado</th>
                <th style={thStyle}>Progreso</th>
                <th style={thStyle}>Score</th>
                <th style={thStyle}>Correccion</th>
                <th style={thStyle}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {participants.map((p) => {
                const estadoMeta = ESTADOS.find((e) => e.value === p.estado);
                const pctProgreso = Math.round((p.respuestas_dadas / p.respuestas_total) * 100);
                return (
                  <tr key={p.participant_id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                    <td style={{ ...tdStyle, fontWeight: 600 }}>{p.participant_id}</td>
                    <td style={tdStyle}>
                      <Pill color={p.grupo === "A" ? "#2563eb" : "#4f46e5"} bg={p.grupo === "A" ? "#dbeafe" : "#e0e7ff"}>
                        {p.grupo === "A" ? "PDF" : "Chatbot"}
                      </Pill>
                    </td>
                    <td style={{ ...tdStyle, maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                      title={p.nombres}>{p.nombres}</td>
                    <td style={{ ...tdStyle, maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                      title={p.carrera_actual}>{p.carrera_actual}</td>
                    <td style={tdStyle}>{p.semestre}</td>
                    <td style={tdStyle}>
                      <Pill color={estadoMeta?.color ?? "#6b7280"} bg={hexToLight(estadoMeta?.color ?? "#6b7280")}>
                        {estadoMeta?.label ?? p.estado}
                      </Pill>
                    </td>
                    <td style={tdStyle}>
                      <div style={{ fontSize: 11, color: "#6b7280" }}>{p.respuestas_dadas}/{p.respuestas_total}</div>
                      <div style={{ width: 60, height: 4, background: "#f3f4f6", borderRadius: 2, marginTop: 2 }}>
                        <div style={{ width: `${pctProgreso}%`, height: "100%", background: "#6366f1", borderRadius: 2 }} />
                      </div>
                    </td>
                    <td style={{ ...tdStyle, fontWeight: 600 }}>{p.test_score != null ? p.test_score.toFixed(1) : "—"}</td>
                    <td style={tdStyle}>
                      {p.items_manuales_pendientes > 0 ? (
                        <Pill color="#dc2626" bg="#fee2e2">{p.items_manuales_pendientes} pend.</Pill>
                      ) : p.items_corregidos > 0 ? (
                        <Pill color="#059669" bg="#d1fae5">OK</Pill>
                      ) : (
                        <span style={{ color: "#d1d5db" }}>—</span>
                      )}
                    </td>
                    <td style={tdStyle}>
                      <button onClick={() => setCorrigiendo(p.participant_id)} style={btnSmallStyle}>
                        Corregir / Ver
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {corrigiendo && (
        <CorreccionModal
          participantId={corrigiendo}
          token={token}
          onClose={() => {
            setCorrigiendo(null);
            fetchData();
          }}
        />
      )}
    </div>
  );
}

function Card({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div style={{ background: "#fff", borderRadius: 10, padding: "12px 14px", boxShadow: "0 1px 3px rgba(0,0,0,0.06)", textAlign: "center" }}>
      <div style={{ fontSize: 24, fontWeight: 800, color }}>{value}</div>
      <div style={{ fontSize: 11, color: "#6b7280", marginTop: 2 }}>{label}</div>
    </div>
  );
}

function Select({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <div>
      <label style={lblStyle}>{label}</label>
      <select value={value} onChange={(e) => onChange(e.target.value)}
        style={{ ...inputStyle, cursor: "pointer" }}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

function Pill({ children, color, bg }: { children: React.ReactNode; color: string; bg: string }) {
  return (
    <span style={{
      padding: "2px 8px", borderRadius: 12, fontSize: 11, fontWeight: 600,
      background: bg, color, whiteSpace: "nowrap",
    }}>{children}</span>
  );
}

function hexToLight(hex: string): string {
  const map: Record<string, string> = {
    "#6366f1": "#e0e7ff",
    "#f59e0b": "#fef3c7",
    "#3b82f6": "#dbeafe",
    "#4f46e5": "#e0e7ff",
    "#10b981": "#d1fae5",
    "#ef4444": "#fee2e2",
  };
  return map[hex] ?? "#f3f4f6";
}

const cardStyle: React.CSSProperties = {
  background: "#fff", borderRadius: 12, padding: 16,
  boxShadow: "0 1px 3px rgba(0,0,0,0.06)", border: "1px solid #e5e7eb",
};
const lblStyle: React.CSSProperties = { fontSize: 11, fontWeight: 600, color: "#6b7280", display: "block", marginBottom: 4 };
const inputStyle: React.CSSProperties = {
  padding: "6px 10px", borderRadius: 6, border: "1px solid #e5e7eb",
  fontSize: 13, outline: "none", background: "#fff", color: "#1f2937",
  fontFamily: "inherit",
};
const btnStyle: React.CSSProperties = {
  padding: "7px 14px", borderRadius: 6, border: "1px solid #e5e7eb",
  background: "#fff", color: "#374151", fontSize: 12, cursor: "pointer",
  fontFamily: "inherit", fontWeight: 600,
};
const btnExport: React.CSSProperties = {
  ...btnStyle, background: "#eef2ff", color: "#4338ca", borderColor: "#c7d2fe",
};
const btnSmallStyle: React.CSSProperties = {
  padding: "4px 10px", borderRadius: 5, border: "1px solid #c7d2fe",
  background: "#eef2ff", color: "#4338ca", fontSize: 11, cursor: "pointer",
  fontFamily: "inherit", fontWeight: 600,
};
const tableStyle: React.CSSProperties = { width: "100%", borderCollapse: "collapse" };
const thStyle: React.CSSProperties = {
  textAlign: "left", padding: "10px 8px", fontSize: 10, fontWeight: 600,
  color: "#9ca3af", textTransform: "uppercase", letterSpacing: "0.5px",
  borderBottom: "1px solid #f3f4f6", background: "#fafafa",
};
const tdStyle: React.CSSProperties = { padding: "8px", fontSize: 12, color: "#374151", verticalAlign: "middle" };
