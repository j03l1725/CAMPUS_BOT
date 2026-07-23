"use client";

import { useCallback, useEffect, useState } from "react";
import { TAREAS } from "@/lib/eval-tareas";

interface EficienciaCanal {
  n: number;
  tiempoMedia: number;
  tiempoMediana: number;
  aciertos: number;
  total: number;
  precisionPct: number;
  palabrasMedia: number;
  vaciasPct: number;
  coberturaPct: number;
}
interface PairedComparison {
  n: number;
  meanPdf: number;
  meanBot: number;
  meanDiff: number;
  percentReduction: number;
  botFasterCount: number;
}
interface PrefConteo { pdf: number; campusbot: number; igual: number }
interface Informe {
  nParticipantes: number;
  eficiencia: { pdf: EficienciaCanal; campusbot: EficienciaCanal };
  comparacionTiempo: PairedComparison;
  sus: { n: number; media: number; interpretacion: string };
  tam: { porSubescala: Record<string, { media: number; acuerdoPct: number }> };
  preferencias: Record<"rapidez" | "seguridad" | "futuro", PrefConteo>;
}
interface TaskRow {
  participant_id: string;
  tarea_id: string;
  canal: "pdf" | "campusbot";
  tiempo_seg: number | null;
  respuesta: string | null;
  acierto: boolean | null;
}
interface PartRow {
  participant_id: string;
  nombres?: string;
  estado?: string;
  orden_contrabalance?: string;
  carrera_actual?: string;
  semestre?: number;
  correo?: string;
  created_at?: string;
  tam_fin_at?: string | null;
}

// Clasificación de estados del flujo intra-sujeto.
const ESTADOS_EN_CURSO = ["registrado", "tareas", "sus", "tam", "intervencion", "test"];
const ETAPA: Record<string, { label: string; pct: number; color: string }> = {
  registrado: { label: "Registrado", pct: 5, color: "#6b7280" },
  tareas: { label: "Tareas", pct: 30, color: "#d97706" },
  sus: { label: "SUS", pct: 60, color: "#d97706" },
  tam: { label: "Cuestionario final", pct: 85, color: "#d97706" },
  intervencion: { label: "En curso", pct: 30, color: "#d97706" },
  test: { label: "En curso", pct: 50, color: "#d97706" },
  completado: { label: "Completada", pct: 100, color: "#16a34a" },
  abandonado: { label: "Cancelada", pct: 0, color: "#9ca3af" },
};

function fecha(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString("es-EC", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}
function diaKey(iso?: string): string {
  if (!iso) return "Sin fecha";
  return new Date(iso).toLocaleDateString("es-EC", { day: "2-digit", month: "2-digit", year: "numeric" });
}
function hora(iso?: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("es-EC", { hour: "2-digit", minute: "2-digit" });
}
interface Detalle {
  participants: PartRow[];
  tasks: TaskRow[];
}

const ENUNCIADO: Record<string, string> = Object.fromEntries(
  TAREAS.map((t) => [t.id, t.enunciado]),
);
const MODELO: Record<string, string> = Object.fromEntries(
  TAREAS.map((t) => [t.id, t.respuestaModelo]),
);

function seg(n: number | string | null): string {
  // Postgres devuelve numeric como texto; coaccionar antes de formatear.
  if (n === null || n === undefined || n === "") return "—";
  const v = Number(n);
  return Number.isFinite(v) ? `${v.toFixed(0)} s` : "—";
}

export default function InformeIntrasujeto({ token }: { token: string }) {
  const [informe, setInforme] = useState<Informe | null>(null);
  const [detalle, setDetalle] = useState<Detalle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  // Enlace único que los estudiantes abren para hacer la evaluación.
  const enlaceRegistro =
    (typeof window !== "undefined" ? window.location.origin : "https://campus-bot.indoamericatech.com") +
    "/evaluacion/registro";

  async function copiarEnlace() {
    try {
      await navigator.clipboard.writeText(enlaceRegistro);
    } catch {
      // Fallback para navegadores sin permiso de clipboard.
      const ta = document.createElement("textarea");
      ta.value = enlaceRegistro;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopiado(true);
    setTimeout(() => setCopiado(false), 1800);
  }

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/evaluation/informe", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        // Token caducado/ inválido: limpiar la sesión y volver al login.
        try { window.localStorage.removeItem("campus_admin_session"); } catch {}
        setError("Tu sesión expiró. Recargando para iniciar sesión de nuevo…");
        setTimeout(() => window.location.reload(), 1200);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Error al cargar");
        return;
      }
      setInforme(data.informe);
      setDetalle(data.detalle);
    } catch {
      setError("Error de red");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function corregir(participant_id: string, tarea_id: string, acierto: boolean) {
    setDetalle((prev) =>
      prev
        ? {
            ...prev,
            tasks: prev.tasks.map((t) =>
              t.participant_id === participant_id && t.tarea_id === tarea_id
                ? { ...t, acierto }
                : t,
            ),
          }
        : prev,
    );
    await fetch("/api/admin/evaluation/tareas/corregir", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ participant_id, tarea_id, acierto }),
    });
    // recargar agregados para reflejar el cambio en % de acierto
    cargar();
  }

  async function accionParticipante(participant_id: string, action: "cancelar" | "reactivar") {
    const verbo = action === "cancelar" ? "cancelar" : "reactivar";
    if (!confirm(`¿Seguro que deseas ${verbo} la evaluación ${participant_id}?`)) return;
    await fetch(`/api/admin/evaluation/participantes/${encodeURIComponent(participant_id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action }),
    });
    cargar();
  }

  async function eliminarParticipante(participant_id: string) {
    if (!confirm(`Eliminar DEFINITIVAMENTE ${participant_id} y todos sus datos (tareas, SUS, cuestionario). Esta acción no se puede deshacer. ¿Continuar?`)) return;
    await fetch(`/api/admin/evaluation/participantes`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ participant_id }),
    });
    cargar();
  }

  if (loading && !informe) return <div style={st.box}>Cargando informe…</div>;
  if (error) return <div style={{ ...st.box, color: "#b91c1c" }}>{error}</div>;
  if (!informe || !detalle) return <div style={st.box}>Sin datos.</div>;

  const ef = informe.eficiencia;
  const cmp = informe.comparacionTiempo;

  // Agrupar tareas por participante para la corrección.
  const porPart = new Map<string, TaskRow[]>();
  for (const t of detalle.tasks) {
    const arr = porPart.get(t.participant_id) ?? [];
    arr.push(t);
    porPart.set(t.participant_id, arr);
  }
  const partsConTareas = detalle.participants.filter((p) => porPart.has(p.participant_id));

  // Gestión de evaluaciones: clasificar TODOS los participantes por estado.
  const todos = detalle.participants
    .slice()
    .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
  const enCurso = todos.filter((p) => ESTADOS_EN_CURSO.includes(p.estado ?? ""));
  const completadas = todos.filter((p) => p.estado === "completado");
  const canceladas = todos.filter((p) => p.estado === "abandonado");
  const tareasResueltas = (pid: string) => (porPart.get(pid) ?? []).filter((t) => (t.respuesta ?? "") !== "").length;

  // Agrupar por FECHA (día) → "Grupo 1, 2, 3…" en orden cronológico.
  // Cada grupo trae su rango horario (primera registro → última finalización).
  const porDia = new Map<string, PartRow[]>();
  for (const p of [...detalle.participants].sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""))) {
    const k = diaKey(p.created_at);
    const arr = porDia.get(k) ?? [];
    arr.push(p);
    porDia.set(k, arr);
  }
  const grupos = [...porDia.entries()].map(([dia, parts], i) => {
    const inicios = parts.map((p) => p.created_at).filter(Boolean).sort() as string[];
    const fines = parts.map((p) => p.tam_fin_at).filter(Boolean).sort() as string[];
    const compl = parts.filter((p) => p.estado === "completado").length;
    return {
      num: i + 1,
      dia,
      parts,
      inicio: inicios[0],
      fin: fines.length ? fines[fines.length - 1] : undefined,
      total: parts.length,
      completadas: compl,
    };
  });

  return (
    <div style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Enlace de evaluación: copiar / abrir */}
      <section style={st.linkBar}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={st.linkLabel}>Enlace para los estudiantes (registro de evaluación)</div>
          <code style={st.linkUrl}>{enlaceRegistro}</code>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button onClick={copiarEnlace} style={st.btnCopiar}>
            {copiado ? "✓ Copiado" : "📋 Copiar enlace"}
          </button>
          <a href={enlaceRegistro} target="_blank" rel="noopener noreferrer" style={st.btnAbrir}>
            ↗ Abrir enlace
          </a>
        </div>
      </section>

      {/* Nota de anonimización */}
      <section style={st.anonBox}>
        <b>Datos anónimos.</b> Los participantes no registran nombres ni cédulas reales (escriben datos
        ficticios), de modo que no se maneja información personal. La participación real está respaldada
        con evidencia fotográfica de cada sesión. Los datos sirven plenamente para el análisis estadístico.
      </section>

      <div style={st.head}>
        <h2 style={st.h2}>Estudio intra-sujeto · {informe.nParticipantes} participantes completados</h2>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <a href={`/api/admin/evaluation/exportar?token=${encodeURIComponent(token)}&tipo=tareas`} style={{ ...st.btnSmall, textDecoration: "none" }}>CSV tareas</a>
          <a href={`/api/admin/evaluation/exportar?token=${encodeURIComponent(token)}&tipo=sus`} style={{ ...st.btnSmall, textDecoration: "none" }}>CSV SUS</a>
          <a href={`/api/admin/evaluation/exportar?token=${encodeURIComponent(token)}&tipo=resultados`} style={{ ...st.btnSmall, textDecoration: "none" }}>CSV resultados</a>
          <button onClick={cargar} style={st.btnSmall}>↻ Actualizar</button>
        </div>
      </div>

      {/* Gestión de evaluaciones */}
      <section style={st.card}>
        <h3 style={st.h3}>Gestión de evaluaciones</h3>
        <div style={st.cards}>
          <div style={{ ...st.statCard, borderColor: "#fcd34d" }}>
            <div style={{ ...st.statNum, color: "#d97706" }}>{enCurso.length}</div>
            <div style={st.statLbl}>En curso</div>
          </div>
          <div style={{ ...st.statCard, borderColor: "#86efac" }}>
            <div style={{ ...st.statNum, color: "#16a34a" }}>{completadas.length}</div>
            <div style={st.statLbl}>Completadas</div>
          </div>
          <div style={{ ...st.statCard, borderColor: "#e5e7eb" }}>
            <div style={{ ...st.statNum, color: "#6b7280" }}>{canceladas.length}</div>
            <div style={st.statLbl}>Canceladas</div>
          </div>
          <div style={{ ...st.statCard, borderColor: "#c7d2fe" }}>
            <div style={{ ...st.statNum, color: "#4f46e5" }}>{todos.length}</div>
            <div style={st.statLbl}>Total</div>
          </div>
        </div>

        {todos.length === 0 ? (
          <p style={st.p}>Aún no hay participantes registrados.</p>
        ) : (
          <table style={st.table}>
            <thead>
              <tr>
                <th style={st.th}>ID</th>
                <th style={st.th}>Nombre</th>
                <th style={st.th}>Estado</th>
                <th style={st.th}>Progreso</th>
                <th style={st.th}>Registro</th>
                <th style={st.th}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {todos.map((p) => {
                const et = ETAPA[p.estado ?? ""] ?? { label: p.estado ?? "—", pct: 0, color: "#6b7280" };
                const activa = ESTADOS_EN_CURSO.includes(p.estado ?? "");
                return (
                  <tr key={p.participant_id}>
                    <td style={st.td}><b>{p.participant_id}</b></td>
                    <td style={st.td}>{p.nombres ?? "—"}</td>
                    <td style={st.td}>
                      <span style={{ ...st.estadoBadge, background: et.color }}>{et.label}</span>
                    </td>
                    <td style={st.td}>
                      {activa ? `${tareasResueltas(p.participant_id)}/${TAREAS.length} tareas · ${et.pct}%` : `${et.pct}%`}
                    </td>
                    <td style={st.td}>{fecha(p.created_at)}</td>
                    <td style={st.td}>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {activa && (
                          <button onClick={() => accionParticipante(p.participant_id, "cancelar")} style={st.btnCancelar}>Cancelar</button>
                        )}
                        {p.estado === "abandonado" && (
                          <button onClick={() => accionParticipante(p.participant_id, "reactivar")} style={st.btnReactivar}>Reactivar</button>
                        )}
                        <button onClick={() => eliminarParticipante(p.participant_id)} style={st.btnEliminar}>Eliminar</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <p style={st.hint}>
          <b>Cancelar</b>: marca la evaluación como cancelada (no se cuenta en el informe; reversible con Reactivar).{" "}
          <b>Eliminar</b>: borra al participante y todos sus datos de forma definitiva. El informe de abajo solo usa las <b>completadas</b>.
        </p>
      </section>

      {/* Grupos de evaluación (por fecha) */}
      <section style={st.card}>
        <h3 style={st.h3}>Grupos de evaluación</h3>
        {grupos.length === 0 ? (
          <p style={st.p}>Aún no hay grupos.</p>
        ) : (
          grupos.map((g) => (
            <div key={g.num} style={st.grupoRow}>
              <span style={st.grupoPill}>Grupo {g.num}</span>
              <span style={st.grupoFecha}>{g.dia}</span>
              <span style={st.grupoHora}>de {hora(g.inicio)} a {hora(g.fin)}</span>
              <span style={st.grupoCount}>{g.completadas} de {g.total} completadas</span>
            </div>
          ))
        )}
        <p style={st.hint}>Cada fecha de evaluación es un grupo. La hora va del primer registro a la última persona que terminó.</p>
      </section>

      {/* Eficiencia */}
      <section style={st.card}>
        <h3 style={st.h3}>Eficiencia por canal</h3>
        <table style={st.table}>
          <thead>
            <tr>
              <th style={st.th}>Canal</th>
              <th style={st.th}>Tiempo medio</th>
              <th style={st.th}>Mediana</th>
              <th style={st.th}>% acierto</th>
              <th style={st.th}>Cobertura claves</th>
              <th style={st.th}>Palabras prom.</th>
              <th style={st.th}>% vacías</th>
              <th style={st.th}>Tareas</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={st.td}>PDF</td>
              <td style={st.td}>{ef.pdf.tiempoMedia.toFixed(1)} s</td>
              <td style={st.td}>{ef.pdf.tiempoMediana.toFixed(1)} s</td>
              <td style={st.td}>{ef.pdf.precisionPct}% ({ef.pdf.aciertos}/{ef.pdf.total})</td>
              <td style={st.td}>{ef.pdf.coberturaPct}%</td>
              <td style={st.td}>{ef.pdf.palabrasMedia}</td>
              <td style={st.td}>{ef.pdf.vaciasPct}%</td>
              <td style={st.td}>{ef.pdf.n}</td>
            </tr>
            <tr>
              <td style={st.td}>CampusBot</td>
              <td style={st.td}>{ef.campusbot.tiempoMedia.toFixed(1)} s</td>
              <td style={st.td}>{ef.campusbot.tiempoMediana.toFixed(1)} s</td>
              <td style={st.td}>{ef.campusbot.precisionPct}% ({ef.campusbot.aciertos}/{ef.campusbot.total})</td>
              <td style={st.td}>{ef.campusbot.coberturaPct}%</td>
              <td style={st.td}>{ef.campusbot.palabrasMedia}</td>
              <td style={st.td}>{ef.campusbot.vaciasPct}%</td>
              <td style={st.td}>{ef.campusbot.n}</td>
            </tr>
          </tbody>
        </table>
        <p style={st.hint}>
          <b>Cobertura claves</b>: % de ideas correctas incluidas (calidad, no solo acierto). ·
          <b> Palabras prom.</b>: detalle de la respuesta. · <b>% vacías</b>: tareas que dejaron sin responder.
          La <b>mediana</b> es más robusta que la media cuando hay pocos casos muy lentos.
        </p>
      </section>

      {/* Comparación pareada */}
      <section style={st.card}>
        <h3 style={st.h3}>Comparación de tiempo (pareada por persona, n={cmp.n})</h3>
        <p style={st.p}>
          Tiempo medio por persona: <b>PDF {cmp.meanPdf.toFixed(1)} s</b> vs <b>CampusBot {cmp.meanBot.toFixed(1)} s</b>.
        </p>
        <p style={st.big}>
          {cmp.meanDiff >= 0 ? "CampusBot fue más rápido" : "El PDF fue más rápido"} en promedio por{" "}
          <b>{Math.abs(cmp.meanDiff).toFixed(1)} s</b> ({Math.abs(cmp.percentReduction).toFixed(1)}%).
        </p>
        <p style={st.p}>El bot fue más rápido en {cmp.botFasterCount} de {cmp.n} participantes.</p>
      </section>

      {/* SUS + TAM */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <section style={st.card}>
          <h3 style={st.h3}>Usabilidad (SUS)</h3>
          <p style={st.big}>{informe.sus.media.toFixed(1)} / 100</p>
          <p style={st.p}>{informe.sus.interpretacion} · n={informe.sus.n} (ref. 68 = promedio)</p>
        </section>
        <section style={st.card}>
          <h3 style={st.h3}>Aceptación (TAM)</h3>
          {Object.entries(informe.tam.porSubescala).map(([sub, v]) => (
            <p key={sub} style={st.p}><b>{sub}</b>: {v.media.toFixed(2)}/5 · {v.acuerdoPct}% de acuerdo</p>
          ))}
        </section>
      </div>

      {/* Preferencias */}
      <section style={st.card}>
        <h3 style={st.h3}>Preferencia (PDF / CampusBot / Igual)</h3>
        {(["rapidez", "seguridad", "futuro"] as const).map((k) => {
          const c = informe.preferencias[k];
          return (
            <p key={k} style={st.p}>
              <b>{k}</b>: PDF {c.pdf} · CampusBot {c.campusbot} · Igual {c.igual}
            </p>
          );
        })}
      </section>

      {/* Validación manual de respuestas (organizada por grupo) */}
      <section style={st.card}>
        <h3 style={st.h3}>Validación manual de respuestas (por grupo)</h3>
        <p style={st.hint}>
          Revisa cada respuesta del participante frente a la <b>respuesta correcta</b> y marca <b>✓ Acierto</b> o
          <b> ✗ Fallo</b>. El sistema pre-marca automáticamente por palabras clave; tú y la experta corrigen lo que haga falta.
        </p>
        {partsConTareas.length === 0 && <p style={st.p}>Aún no hay tareas registradas.</p>}
        {grupos.map((g) => {
          const partsG = g.parts.filter((p) => porPart.has(p.participant_id));
          if (partsG.length === 0) return null;
          return (
            <div key={g.num}>
              <div style={st.grupoHeader}>
                Grupo {g.num} · {g.dia} · de {hora(g.inicio)} a {hora(g.fin)} · {partsG.length} participantes
              </div>
              {partsG.map((p) => {
                const tareas = (porPart.get(p.participant_id) ?? []).slice().sort((a, b) => a.tarea_id.localeCompare(b.tarea_id));
                const aciertos = tareas.filter((t) => t.acierto === true).length;
                const corregidas = tareas.filter((t) => t.acierto !== null && t.acierto !== undefined).length;
                return (
                  <div key={p.participant_id} style={st.partBlock}>
                    <div style={st.partHead}>
                      <b>{p.participant_id}</b> · orden {p.orden_contrabalance ?? "—"} ·{" "}
                      <span style={{ color: "#16a34a", fontWeight: 700 }}>{aciertos} aciertos</span> / {corregidas} corregidas de {tareas.length}
                    </div>
                    {tareas.map((t) => (
                      <div key={t.tarea_id} style={st.taskRow}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={st.taskTitle}>
                            <span style={st.badge}>{t.tarea_id}</span>{" "}
                            <span style={st.canal}>{t.canal === "pdf" ? "📄 PDF" : "🤖 CampusBot"}</span>{" "}
                            <span style={st.tiempo}>{seg(t.tiempo_seg)}</span>{" "}
                            {t.acierto === true && <span style={st.autoOk}>auto: acierto</span>}
                            {t.acierto === false && <span style={st.autoBad}>auto: fallo</span>}
                          </div>
                          <div style={st.enun}>{ENUNCIADO[t.tarea_id]}</div>
                          <div style={st.respBox}><b>Respuesta del participante:</b> {t.respuesta || <i>(vacía)</i>}</div>
                          <div style={st.modeloFull}><b>Respuesta correcta:</b> {MODELO[t.tarea_id]}</div>
                        </div>
                        <div style={st.acciones}>
                          <button
                            onClick={() => corregir(t.participant_id, t.tarea_id, true)}
                            style={{ ...st.btnAcierto, ...(t.acierto === true ? st.btnAciertoOn : {}) }}
                          >✓ Acierto</button>
                          <button
                            onClick={() => corregir(t.participant_id, t.tarea_id, false)}
                            style={{ ...st.btnFallo, ...(t.acierto === false ? st.btnFalloOn : {}) }}
                          >✗ Fallo</button>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          );
        })}
      </section>
    </div>
  );
}

const st: Record<string, React.CSSProperties> = {
  box: { padding: 24, color: "#374151", fontSize: 14 },
  head: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  h2: { margin: 0, fontSize: 16, color: "#111827" },
  h3: { margin: "0 0 10px", fontSize: 14, color: "#4338ca" },
  card: { background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: 16 },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 },
  th: { textAlign: "left", padding: "6px 8px", borderBottom: "2px solid #e5e7eb", color: "#6b7280", fontSize: 12 },
  td: { padding: "6px 8px", borderBottom: "1px solid #f3f4f6" },
  p: { margin: "4px 0", fontSize: 13, color: "#374151" },
  big: { margin: "4px 0", fontSize: 18, fontWeight: 800, color: "#4f46e5" },
  btnSmall: { padding: "6px 12px", background: "#eef2ff", color: "#4338ca", border: "1px solid #c7d2fe", borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: "pointer" },
  partBlock: { border: "1px solid #e5e7eb", borderRadius: 10, padding: 12, marginBottom: 12 },
  partHead: { fontSize: 13, color: "#111827", marginBottom: 8 },
  taskRow: { display: "flex", gap: 12, alignItems: "flex-start", padding: "8px 0", borderTop: "1px solid #f3f4f6" },
  taskTitle: { fontSize: 13, marginBottom: 4 },
  badge: { background: "#4338ca", color: "#fff", padding: "1px 7px", borderRadius: 4, fontSize: 11, fontWeight: 700 },
  canal: { color: "#4f46e5", fontWeight: 600, fontSize: 12 },
  tiempo: { color: "#6b7280", fontSize: 12 },
  enun: { fontSize: 13, color: "#1f2937", fontWeight: 600 },
  resp: { fontSize: 13, color: "#374151", margin: "3px 0" },
  modelo: { fontSize: 11, color: "#9ca3af", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 520 },
  acciones: { display: "flex", flexDirection: "column", gap: 6 },
  btnAcierto: { padding: "6px 10px", background: "#fff", color: "#16a34a", border: "1px solid #86efac", borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" },
  btnAciertoOn: { background: "#16a34a", color: "#fff", borderColor: "#16a34a" },
  btnFallo: { padding: "6px 10px", background: "#fff", color: "#dc2626", border: "1px solid #fca5a5", borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" },
  btnFalloOn: { background: "#dc2626", color: "#fff", borderColor: "#dc2626" },
  cards: { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10, marginBottom: 14 },
  statCard: { background: "#fff", border: "2px solid #e5e7eb", borderRadius: 10, padding: "12px 10px", textAlign: "center" },
  statNum: { fontSize: 26, fontWeight: 800, lineHeight: 1 },
  statLbl: { fontSize: 12, color: "#6b7280", marginTop: 4 },
  estadoBadge: { color: "#fff", padding: "2px 8px", borderRadius: 999, fontSize: 11, fontWeight: 700, whiteSpace: "nowrap" },
  hint: { fontSize: 11, color: "#9ca3af", marginTop: 10, lineHeight: 1.5 },
  btnCancelar: { padding: "5px 10px", background: "#fff", color: "#d97706", border: "1px solid #fcd34d", borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: "pointer" },
  btnReactivar: { padding: "5px 10px", background: "#fff", color: "#4f46e5", border: "1px solid #c7d2fe", borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: "pointer" },
  btnEliminar: { padding: "5px 10px", background: "#fff", color: "#dc2626", border: "1px solid #fca5a5", borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: "pointer" },
  linkBar: { display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", background: "#eef2ff", border: "1px solid #c7d2fe", borderRadius: 12, padding: "12px 16px" },
  linkLabel: { fontSize: 12, color: "#4338ca", fontWeight: 700, marginBottom: 3 },
  linkUrl: { fontSize: 13, color: "#1f2937", background: "#fff", border: "1px solid #e0e7ff", borderRadius: 6, padding: "4px 8px", display: "inline-block", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  btnCopiar: { padding: "8px 14px", background: "#4f46e5", color: "#fff", border: "none", borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" },
  btnAbrir: { padding: "8px 14px", background: "#fff", color: "#4338ca", border: "1px solid #c7d2fe", borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap", textDecoration: "none", display: "inline-flex", alignItems: "center" },
  anonBox: { background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 10, padding: "10px 14px", fontSize: 12.5, color: "#92400e", lineHeight: 1.5 },
  grupoRow: { display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "8px 0", borderBottom: "1px solid #f3f4f6" },
  grupoPill: { background: "#4338ca", color: "#fff", padding: "2px 12px", borderRadius: 999, fontSize: 12, fontWeight: 800 },
  grupoFecha: { fontWeight: 700, color: "#111827", fontSize: 13 },
  grupoHora: { color: "#6b7280", fontSize: 12.5 },
  grupoCount: { marginLeft: "auto", color: "#16a34a", fontWeight: 700, fontSize: 12.5 },
  grupoHeader: { background: "#eef2ff", color: "#3730a3", fontWeight: 800, fontSize: 13, padding: "8px 12px", borderRadius: 8, margin: "14px 0 8px" },
  respBox: { fontSize: 13, color: "#111827", margin: "4px 0", background: "#f8fafc", border: "1px solid #e5e7eb", borderRadius: 6, padding: "6px 8px" },
  modeloFull: { fontSize: 12.5, color: "#4b5563", margin: "3px 0", lineHeight: 1.45 },
  autoOk: { color: "#16a34a", fontSize: 11, fontWeight: 700 },
  autoBad: { color: "#dc2626", fontSize: 11, fontWeight: 700 },
};
