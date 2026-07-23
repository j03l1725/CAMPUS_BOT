"use client";

import { useState, useEffect, useCallback } from "react";
import { createBrowserSupabase } from "@/lib/supabase-admin";
import type { Session } from "@supabase/supabase-js";
import InformeIntrasujeto from "@/components/evaluacion/admin/InformeIntrasujeto";

// ============================================
// Types
// ============================================
interface ChatSession {
  id: number;
  session_id: string;
  nombre: string | null;
  email: string | null;
  telefono: string | null;
  carrera_interes: string | null;
  universidad_origen: string | null;
  score: number;
  score_breakdown: Record<string, number>;
  lead_temperature: "hot" | "warm" | "cold" | "info";
  messages: Array<{ role: string; content: string }>;
  message_count: number;
  intents_detected: string[];
  platform: string;
  contact_status: "new" | "contacted" | "in_process" | "converted" | "lost";
  admin_notes: string | null;
  contacted_by: string | null;
  contacted_at: string | null;
  created_at: string;
  updated_at: string;
}

interface Stats {
  total_sessions: number;
  hot_leads: number;
  warm_leads: number;
  cold_leads: number;
  info_only: number;
  new_count: number;
  contacted_count: number;
  converted_count: number;
  avg_score: number;
  today_sessions: number;
  week_sessions: number;
  with_contact_data: number;
}

// ============================================
// Constants
// ============================================
const TEMP_COLORS: Record<string, { bg: string; text: string; label: string }> = {
  hot: { bg: "#fee2e2", text: "#dc2626", label: "Caliente" },
  warm: { bg: "#fef3c7", text: "#d97706", label: "Tibio" },
  cold: { bg: "#dbeafe", text: "#2563eb", label: "Frio" },
  info: { bg: "#f3f4f6", text: "#6b7280", label: "Info" },
};

const STATUS_OPTIONS = [
  { value: "new", label: "Nuevo", color: "#6366f1" },
  { value: "contacted", label: "Contactado", color: "#f59e0b" },
  { value: "in_process", label: "En proceso", color: "#3b82f6" },
  { value: "converted", label: "Convertido", color: "#10b981" },
  { value: "lost", label: "Perdido", color: "#ef4444" },
];

const INTENT_LABELS: Record<string, string> = {
  pregunta_requisitos: "Requisitos",
  pregunta_costos: "Costos",
  pregunta_plazos: "Plazos/Fechas",
  contacto_asesor: "Quiere asesor",
  menciona_carrera: "Carrera",
  menciona_universidad: "Univ. origen",
  documentacion_extranjero: "Extranjero",
  "proporcionó_datos_contacto": "Dio datos",
  engagement_alto: "Engagement alto",
  engagement_medio: "Engagement medio",
};

// ============================================
// Main Component
// ============================================
export default function AdminPanel() {
  const [authSession, setAuthSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  // Auth check
  useEffect(() => {
    const sb = createBrowserSupabase();
    sb.auth.getSession().then(({ data }) => {
      setAuthSession(data.session);
      setLoading(false);
    });
    const { data: listener } = sb.auth.onAuthStateChange((_event, session) => {
      setAuthSession(session);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  if (loading) {
    return (
      <div style={styles.centerScreen}>
        <div style={styles.spinner} />
      </div>
    );
  }

  if (!authSession) {
    return <LoginForm onLogin={setAuthSession} />;
  }

  return <DashboardWithTabs session={authSession} />;
}

// ============================================
// Login Form
// ============================================
function LoginForm({ onLogin }: { onLogin: (s: Session) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");

    const sb = createBrowserSupabase();
    const { data, error: authError } = await sb.auth.signInWithPassword({
      email,
      password,
    });

    if (authError) {
      setError("Credenciales incorrectas");
      setSubmitting(false);
      return;
    }

    if (data.session) onLogin(data.session);
    setSubmitting(false);
  };

  return (
    <div style={styles.centerScreen}>
      <form onSubmit={handleSubmit} style={styles.loginCard}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div style={{ fontSize: 28, marginBottom: 8 }}>&#127891;</div>
          <h1 style={{ fontSize: 20, fontWeight: 700, color: "#1f2937" }}>
            Panel de Homologaciones
          </h1>
          <p style={{ fontSize: 13, color: "#6b7280", marginTop: 4 }}>
            Universidad Tecnologica Indoamerica
          </p>
        </div>

        {error && (
          <div style={styles.errorBox}>{error}</div>
        )}

        <input
          type="email"
          placeholder="Correo"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          style={styles.input}
          required
        />
        <input
          type="password"
          placeholder="Contrasena"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={styles.input}
          required
        />
        <button
          type="submit"
          disabled={submitting}
          style={{
            ...styles.btnPrimary,
            opacity: submitting ? 0.7 : 1,
          }}
        >
          {submitting ? "Ingresando..." : "Ingresar"}
        </button>
      </form>
    </div>
  );
}

// ============================================
// Dashboard
// ============================================
function Dashboard({ session, hideHeader }: { session: Session; hideHeader?: boolean }) {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<ChatSession | null>(null);
  const [total, setTotal] = useState(0);

  const token = session.access_token;

  const fetchData = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (filter !== "all") params.set("filter", filter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (search) params.set("search", search);

    const [sessRes, statsRes] = await Promise.all([
      fetch(`/api/admin/sessions?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
      fetch("/api/admin/stats", {
        headers: { Authorization: `Bearer ${token}` },
      }),
    ]);

    if (sessRes.ok) {
      const data = await sessRes.json();
      setSessions(data.sessions || []);
      setTotal(data.total || 0);
    }
    if (statsRes.ok) {
      setStats(await statsRes.json());
    }
    setLoading(false);
  }, [token, filter, statusFilter, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const updateSession = async (id: number, updates: Record<string, string | null>) => {
    await fetch("/api/admin/sessions", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id, ...updates }),
    });
    fetchData();
  };

  const deleteSession = async (id: number) => {
    if (!confirm("Eliminar este registro? Esta accion no se puede deshacer.")) return;
    await fetch("/api/admin/sessions", {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id }),
    });
    if (selected?.id === id) setSelected(null);
    fetchData();
  };

  return (
    <div style={hideHeader ? { flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minHeight: 0 } : styles.dashboard}>
      {/* Stats Cards */}
      {stats && (
        <div style={styles.statsGrid}>
          <StatCard label="Hoy" value={stats.today_sessions} color="#6366f1" />
          <StatCard label="Semana" value={stats.week_sessions} color="#3b82f6" />
          <StatCard label="Calientes" value={stats.hot_leads} color="#dc2626" />
          <StatCard label="Tibios" value={stats.warm_leads} color="#d97706" />
          <StatCard label="Frios" value={stats.cold_leads} color="#2563eb" />
          <StatCard label="Con datos" value={stats.with_contact_data} color="#10b981" />
          <StatCard label="Nuevos" value={stats.new_count} color="#6366f1" />
          <StatCard label="Convertidos" value={stats.converted_count} color="#10b981" />
          <StatCard label="Score prom." value={stats.avg_score} color="#6366f1" />
          <StatCard label="Total" value={stats.total_sessions} color="#374151" />
        </div>
      )}

      {/* Filters */}
      <div style={styles.filters}>
        <input
          type="text"
          placeholder="Buscar por nombre, email o telefono..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ ...styles.input, flex: 1, minWidth: 200 }}
        />
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          style={styles.select}
        >
          <option value="all">Temperatura: Todas</option>
          <option value="hot">Calientes</option>
          <option value="warm">Tibios</option>
          <option value="cold">Frios</option>
          <option value="info">Solo info</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={styles.select}
        >
          <option value="all">Estado: Todos</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        <button onClick={fetchData} style={styles.btnSmall}>
          Actualizar
        </button>
      </div>

      {/* Main Content */}
      <div style={styles.mainContent}>
        {/* Sessions Table */}
        <div style={{ flex: 1, overflow: "auto" }}>
          {loading ? (
            <div style={{ textAlign: "center", padding: 40, color: "#9ca3af" }}>
              Cargando...
            </div>
          ) : sessions.length === 0 ? (
            <div style={{ textAlign: "center", padding: 40, color: "#9ca3af" }}>
              No hay sesiones{filter !== "all" || statusFilter !== "all" ? " con estos filtros" : " aun"}
            </div>
          ) : (
            <>
              <p style={{ fontSize: 12, color: "#9ca3af", marginBottom: 8 }}>
                {total} sesiones encontradas
              </p>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Score</th>
                    <th style={styles.th}>Temp.</th>
                    <th style={styles.th}>Nombre</th>
                    <th style={styles.th}>Contacto</th>
                    <th style={styles.th}>Intenciones</th>
                    <th style={styles.th}>Msgs</th>
                    <th style={styles.th}>Estado</th>
                    <th style={styles.th}>Fecha</th>
                    <th style={{ ...styles.th, width: 50 }}></th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr
                      key={s.id}
                      onClick={() => setSelected(s)}
                      style={{
                        ...styles.tr,
                        background: selected?.id === s.id ? "#eff6ff" : "transparent",
                        cursor: "pointer",
                      }}
                    >
                      <td style={styles.td}>
                        <span style={{
                          fontWeight: 700,
                          fontSize: 16,
                          color: s.score >= 80 ? "#dc2626" : s.score >= 50 ? "#d97706" : "#6b7280",
                        }}>
                          {s.score}
                        </span>
                      </td>
                      <td style={styles.td}>
                        <span style={{
                          padding: "2px 8px",
                          borderRadius: 12,
                          fontSize: 11,
                          fontWeight: 600,
                          background: TEMP_COLORS[s.lead_temperature]?.bg,
                          color: TEMP_COLORS[s.lead_temperature]?.text,
                        }}>
                          {TEMP_COLORS[s.lead_temperature]?.label}
                        </span>
                      </td>
                      <td style={styles.td}>
                        <div style={{ fontWeight: 500 }}>{s.nombre || "—"}</div>
                        {s.universidad_origen && (
                          <div style={{ fontSize: 11, color: "#9ca3af" }}>{s.universidad_origen}</div>
                        )}
                      </td>
                      <td style={styles.td}>
                        {s.email && <div style={{ fontSize: 12 }}>{s.email}</div>}
                        {s.telefono && <div style={{ fontSize: 12, color: "#6b7280" }}>{s.telefono}</div>}
                        {!s.email && !s.telefono && <span style={{ color: "#d1d5db" }}>—</span>}
                      </td>
                      <td style={styles.td}>
                        <div style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
                          {(s.intents_detected || []).slice(0, 3).map((intent, i) => (
                            <span key={i} style={styles.intentTag}>
                              {INTENT_LABELS[intent] || intent}
                            </span>
                          ))}
                          {(s.intents_detected || []).length > 3 && (
                            <span style={styles.intentTag}>+{s.intents_detected.length - 3}</span>
                          )}
                        </div>
                      </td>
                      <td style={{ ...styles.td, textAlign: "center" }}>{s.message_count}</td>
                      <td style={styles.td}>
                        <select
                          value={s.contact_status}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => updateSession(s.id, { contact_status: e.target.value })}
                          style={{
                            ...styles.selectSmall,
                            color: STATUS_OPTIONS.find((o) => o.value === s.contact_status)?.color,
                          }}
                        >
                          {STATUS_OPTIONS.map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </select>
                      </td>
                      <td style={{ ...styles.td, fontSize: 11, color: "#9ca3af" }}>
                        {formatDate(s.created_at)}
                      </td>
                      <td style={{ ...styles.td, textAlign: "center" }}>
                        <button
                          onClick={(e) => { e.stopPropagation(); deleteSession(s.id); }}
                          title="Eliminar registro"
                          style={styles.btnDelete}
                        >
                          &#x2715;
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>

        {/* Detail Panel */}
        {selected && (
          <DetailPanel
            session={selected}
            onUpdate={(updates) => updateSession(selected.id, updates)}
            onDelete={deleteSession}
            onClose={() => setSelected(null)}
          />
        )}
      </div>
    </div>
  );
}

// ============================================
// Detail Panel (Conversation + Notes)
// ============================================
function DetailPanel({
  session: s,
  onUpdate,
  onDelete,
  onClose,
}: {
  session: ChatSession;
  onUpdate: (u: Record<string, string | null>) => void;
  onDelete: (id: number) => void;
  onClose: () => void;
}) {
  const [notes, setNotes] = useState(s.admin_notes || "");

  useEffect(() => {
    setNotes(s.admin_notes || "");
  }, [s.id, s.admin_notes]);

  return (
    <div style={styles.detailPanel}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h3 style={{ fontSize: 15, fontWeight: 700, color: "#1f2937" }}>
          Detalle del Prospecto
        </h3>
        <div style={{ display: "flex", gap: 6 }}>
          <button
            onClick={() => onDelete(s.id)}
            style={{ ...styles.btnSmall, padding: "4px 8px", color: "#dc2626", borderColor: "#fecaca" }}
          >
            Eliminar
          </button>
          <button onClick={onClose} style={{ ...styles.btnSmall, padding: "4px 8px" }}>X</button>
        </div>
      </div>

      {/* Score */}
      <div style={{ textAlign: "center", marginBottom: 16 }}>
        <div style={{
          fontSize: 36, fontWeight: 800,
          color: s.score >= 80 ? "#dc2626" : s.score >= 50 ? "#d97706" : s.score >= 20 ? "#2563eb" : "#9ca3af",
        }}>
          {s.score}
        </div>
        <span style={{
          padding: "3px 12px", borderRadius: 12, fontSize: 12, fontWeight: 600,
          background: TEMP_COLORS[s.lead_temperature]?.bg,
          color: TEMP_COLORS[s.lead_temperature]?.text,
        }}>
          {TEMP_COLORS[s.lead_temperature]?.label}
        </span>
      </div>

      {/* Contact Info */}
      <div style={styles.detailSection}>
        <h4 style={styles.detailTitle}>Datos de Contacto</h4>
        <InfoRow label="Nombre" value={s.nombre} />
        <InfoRow label="Email" value={s.email} />
        <InfoRow label="Telefono" value={s.telefono} isPhone />
        <InfoRow label="Carrera" value={s.carrera_interes} />
        <InfoRow label="Univ. origen" value={s.universidad_origen} />
        <InfoRow label="Plataforma" value={s.platform} />
      </div>

      {/* Score Breakdown */}
      <div style={styles.detailSection}>
        <h4 style={styles.detailTitle}>Desglose del Score</h4>
        {Object.entries(s.score_breakdown || {}).map(([key, val]) => (
          val > 0 ? (
            <div key={key} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, padding: "2px 0" }}>
              <span style={{ color: "#6b7280" }}>{key.replace(/_/g, " ")}</span>
              <span style={{ fontWeight: 600, color: "#1f2937" }}>+{val}</span>
            </div>
          ) : null
        ))}
      </div>

      {/* Intents */}
      <div style={styles.detailSection}>
        <h4 style={styles.detailTitle}>Intenciones Detectadas</h4>
        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
          {(s.intents_detected || []).map((intent, i) => (
            <span key={i} style={{ ...styles.intentTag, fontSize: 11 }}>
              {INTENT_LABELS[intent] || intent}
            </span>
          ))}
          {(!s.intents_detected || s.intents_detected.length === 0) && (
            <span style={{ fontSize: 12, color: "#d1d5db" }}>Ninguna</span>
          )}
        </div>
      </div>

      {/* Admin Notes */}
      <div style={styles.detailSection}>
        <h4 style={styles.detailTitle}>Notas del Administrador</h4>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Agregar notas sobre este prospecto..."
          style={styles.textarea}
          rows={3}
        />
        <button
          onClick={() => onUpdate({ admin_notes: notes })}
          style={{ ...styles.btnSmall, marginTop: 6 }}
        >
          Guardar notas
        </button>
      </div>

      {/* Conversation */}
      <div style={styles.detailSection}>
        <h4 style={styles.detailTitle}>
          Conversacion ({s.message_count} msgs)
        </h4>
        <div style={styles.chatHistory}>
          {(s.messages || []).map((msg, i) => (
            <div key={i} style={{
              padding: "6px 10px",
              borderRadius: 8,
              fontSize: 12,
              lineHeight: 1.4,
              background: msg.role === "user" ? "#eff6ff" : "#f9fafb",
              border: `1px solid ${msg.role === "user" ? "#bfdbfe" : "#e5e7eb"}`,
              alignSelf: msg.role === "user" ? "flex-end" : "flex-start",
              maxWidth: "90%",
            }}>
              <div style={{ fontSize: 10, fontWeight: 600, color: msg.role === "user" ? "#2563eb" : "#6b7280", marginBottom: 2 }}>
                {msg.role === "user" ? "Prospecto" : "CampusBot"}
              </div>
              {msg.content}
            </div>
          ))}
          {(!s.messages || s.messages.length === 0) && (
            <span style={{ fontSize: 12, color: "#d1d5db" }}>Sin mensajes registrados</span>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================
// Dashboard with Tabs (Prospectos | Evaluacion)
// ============================================
function DashboardWithTabs({ session }: { session: Session }) {
  const [tab, setTab] = useState<"prospectos" | "evaluacion">("prospectos");

  return (
    <div style={styles.dashboard}>
      {/* Header with tabs */}
      <header style={styles.header}>
        <div>
          <h1 style={{ fontSize: 18, fontWeight: 700, color: "#1f2937" }}>
            Panel de Homologaciones
          </h1>
          <p style={{ fontSize: 12, color: "#6b7280" }}>
            CampusBot UTI — Gestion de prospectos e investigacion
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ display: "flex", gap: 2, background: "#f3f4f6", borderRadius: 8, padding: 2 }}>
            <button
              onClick={() => setTab("prospectos")}
              style={{
                padding: "6px 16px", borderRadius: 6, border: "none", fontSize: 13, fontWeight: 600,
                cursor: "pointer", fontFamily: "inherit",
                background: tab === "prospectos" ? "#fff" : "transparent",
                color: tab === "prospectos" ? "#6366f1" : "#6b7280",
                boxShadow: tab === "prospectos" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
              }}
            >
              Prospectos
            </button>
            <button
              onClick={() => setTab("evaluacion")}
              style={{
                padding: "6px 16px", borderRadius: 6, border: "none", fontSize: 13, fontWeight: 600,
                cursor: "pointer", fontFamily: "inherit",
                background: tab === "evaluacion" ? "#fff" : "transparent",
                color: tab === "evaluacion" ? "#6366f1" : "#6b7280",
                boxShadow: tab === "evaluacion" ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
              }}
            >
              Evaluacion
            </button>
          </div>
          <span className="admin-hide-sm" style={{ fontSize: 12, color: "#9ca3af" }}>{session.user.email}</span>
          <button onClick={async () => {
            const sb = createBrowserSupabase();
            await sb.auth.signOut();
            window.location.reload();
          }} style={styles.btnSmall}>
            Salir
          </button>
        </div>
      </header>

      {tab === "prospectos" ? (
        <Dashboard session={session} hideHeader />
      ) : (
        <EvaluacionWrapper session={session} />
      )}
    </div>
  );
}

function EvaluacionWrapper({ session }: { session: Session }) {
  // Diseño intra-sujeto: una sola vista. Las pestañas A/B viejas se retiraron.
  return (
    <div style={{ flex: 1, overflowY: "auto", WebkitOverflowScrolling: "touch", minHeight: 0 }}>
      <InformeIntrasujeto token={session.access_token} />
    </div>
  );
}

// ============================================
// Helpers
// ============================================
function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div style={styles.statCard}>
      <div style={{ fontSize: 24, fontWeight: 800, color }}>{value}</div>
      <div style={{ fontSize: 11, color: "#6b7280", marginTop: 2 }}>{label}</div>
    </div>
  );
}

function InfoRow({ label, value, isPhone }: { label: string; value: string | null; isPhone?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, padding: "3px 0" }}>
      <span style={{ color: "#9ca3af" }}>{label}</span>
      {value ? (
        isPhone ? (
          <a href={`https://wa.me/${value.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer"
            style={{ color: "#25D366", fontWeight: 500, textDecoration: "none" }}>
            {value}
          </a>
        ) : (
          <span style={{ fontWeight: 500, color: "#1f2937" }}>{value}</span>
        )
      ) : (
        <span style={{ color: "#d1d5db" }}>—</span>
      )}
    </div>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  if (diff < 60000) return "Ahora";
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h`;
  return d.toLocaleDateString("es-EC", { day: "2-digit", month: "short" });
}

// ============================================
// Styles
// ============================================
const styles: Record<string, React.CSSProperties> = {
  centerScreen: {
    width: "100%", height: "100vh", display: "flex", alignItems: "center",
    justifyContent: "center", background: "#f3f4f6",
  },
  spinner: {
    width: 32, height: 32, border: "3px solid #e5e7eb", borderTopColor: "#6366f1",
    borderRadius: "50%", animation: "spin 0.8s linear infinite",
  },
  loginCard: {
    background: "#fff", borderRadius: 16, padding: "32px 28px", width: "100%",
    maxWidth: 380, boxShadow: "0 4px 24px rgba(0,0,0,0.08)",
    display: "flex", flexDirection: "column", gap: 12,
  },
  errorBox: {
    background: "#fef2f2", color: "#dc2626", padding: "8px 12px", borderRadius: 8,
    fontSize: 13, textAlign: "center",
  },
  input: {
    padding: "10px 14px", borderRadius: 8, border: "1px solid #e5e7eb",
    fontSize: 14, outline: "none", background: "#fff", color: "#1f2937",
    fontFamily: "inherit",
  },
  select: {
    padding: "10px 14px", borderRadius: 8, border: "1px solid #e5e7eb",
    fontSize: 13, outline: "none", background: "#fff", color: "#1f2937",
    fontFamily: "inherit", cursor: "pointer",
  },
  selectSmall: {
    padding: "4px 6px", borderRadius: 6, border: "1px solid #e5e7eb",
    fontSize: 11, fontWeight: 600, outline: "none", background: "#fff",
    fontFamily: "inherit", cursor: "pointer",
  },
  textarea: {
    width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid #e5e7eb",
    fontSize: 12, outline: "none", fontFamily: "inherit", resize: "vertical" as const,
    color: "#1f2937",
  },
  btnPrimary: {
    padding: "11px 0", borderRadius: 8, border: "none", background: "#6366f1",
    color: "#fff", fontSize: 14, fontWeight: 600, cursor: "pointer", marginTop: 4,
  },
  btnSmall: {
    padding: "6px 12px", borderRadius: 6, border: "1px solid #e5e7eb",
    background: "#fff", color: "#6b7280", fontSize: 12, cursor: "pointer",
    fontFamily: "inherit",
  },
  dashboard: {
    width: "100%", height: "100vh", overflow: "hidden", background: "#f9fafb",
    display: "flex", flexDirection: "column",
  },
  header: {
    display: "flex", justifyContent: "space-between", alignItems: "center",
    padding: "12px 24px", background: "#fff", borderBottom: "1px solid #e5e7eb",
    flexShrink: 0, flexWrap: "wrap", gap: 10,
  },
  statsGrid: {
    display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(110px, 1fr))",
    gap: 10, padding: "16px 24px",
  },
  statCard: {
    background: "#fff", borderRadius: 10, padding: "12px 14px",
    boxShadow: "0 1px 3px rgba(0,0,0,0.06)", textAlign: "center",
  },
  filters: {
    display: "flex", gap: 10, padding: "0 24px 12px", flexWrap: "wrap",
    alignItems: "center",
  },
  mainContent: {
    display: "flex", flex: 1, padding: "0 24px 24px", gap: 16,
    overflow: "hidden", minHeight: 0,
  },
  table: {
    width: "100%", borderCollapse: "collapse", background: "#fff",
    borderRadius: 10, overflow: "hidden",
    boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
  },
  th: {
    textAlign: "left", padding: "10px 12px", fontSize: 11, fontWeight: 600,
    color: "#9ca3af", textTransform: "uppercase", letterSpacing: "0.5px",
    borderBottom: "1px solid #f3f4f6", background: "#fafafa",
  },
  tr: {
    borderBottom: "1px solid #f3f4f6", transition: "background 0.15s",
  },
  td: {
    padding: "10px 12px", fontSize: 13, color: "#374151",
    verticalAlign: "middle",
  },
  intentTag: {
    padding: "1px 6px", borderRadius: 4, fontSize: 10, fontWeight: 500,
    background: "#f3f4f6", color: "#6b7280",
  },
  detailPanel: {
    width: 380, minWidth: 380, background: "#fff", borderRadius: 12,
    padding: 20, boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
    overflowY: "auto", maxHeight: "calc(100vh - 220px)",
  },
  detailSection: {
    marginBottom: 16, padding: "12px 0", borderTop: "1px solid #f3f4f6",
  },
  detailTitle: {
    fontSize: 12, fontWeight: 700, color: "#6b7280", marginBottom: 8,
    textTransform: "uppercase", letterSpacing: "0.5px",
  },
  chatHistory: {
    display: "flex", flexDirection: "column", gap: 6, maxHeight: 300,
    overflowY: "auto", padding: "4px 0",
  },
  btnDelete: {
    width: 24, height: 24, borderRadius: 6, border: "none",
    background: "transparent", color: "#d1d5db", cursor: "pointer",
    fontSize: 12, display: "flex", alignItems: "center", justifyContent: "center",
    transition: "all 0.15s",
  },
};
