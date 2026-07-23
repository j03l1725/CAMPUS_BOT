"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  descriptive,
  compareGroups,
  cronbachAlpha,
  kr20,
  type GroupComparison,
  type DescriptiveStats,
} from "@/lib/statistics";
import { TEST_ITEMS } from "@/lib/evaluacion-items";

interface Participant {
  participant_id: string;
  grupo: "A" | "B";
  nombres: string;
  carrera_actual: string;
  estado: string;
  registrado_at: string | null;
}
interface Response {
  participant_id: string;
  item_number: number;
  dimension: string;
  tipo: string;
  puntaje: number | null;
}
interface Result {
  participant_id: string;
  grupo: "A" | "B";
  test_score: number | null;
  test_precision: number | null;
  time_minutes: number | null;
  num_consultas: number | null;
  tarea_completada: boolean | null;
  up1: number | null; up2: number | null; up3: number | null; up4: number | null; up5: number | null; up6: number | null;
  fup1: number | null; fup2: number | null; fup3: number | null; fup4: number | null; fup5: number | null;
  iuf1: number | null; iuf2: number | null; iuf3: number | null;
  sg1: number | null; sg2: number | null; sg3: number | null;
  open_response: string | null;
}

export default function InformePanel({ token }: { token: string }) {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [responses, setResponses] = useState<Response[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(true);
  const [incluyeSim, setIncluyeSim] = useState(true);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const [pRes, rRes] = await Promise.all([
      fetch(`/api/admin/evaluation/participantes?`, { headers: { Authorization: `Bearer ${token}` } }),
      fetch(`/api/admin/evaluation`, { headers: { Authorization: `Bearer ${token}` } }),
    ]);
    const [pJson, rJson] = await Promise.all([pRes.json(), rRes.json()]);
    const parts = (pJson.participants || []) as Participant[];
    const rs = (rJson.results || []) as Result[];

    const ids = parts.map((p) => p.participant_id);
    let allResponses: Response[] = [];
    if (ids.length > 0) {
      const detailRes = await Promise.all(
        ids.map((id) =>
          fetch(`/api/admin/evaluation/participantes/${id}`, { headers: { Authorization: `Bearer ${token}` } })
            .then((r) => r.json())
            .catch(() => ({ responses: [] }))
        )
      );
      allResponses = detailRes.flatMap((d) => d.responses as Response[]);
    }

    setParticipants(parts);
    setResponses(allResponses);
    setResults(rs);
    setLoading(false);
  }, [token]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const filtered = useMemo(() => {
    const keep = (id: string) => (incluyeSim ? true : !id.startsWith("SIM-"));
    return {
      participants: participants.filter((p) => keep(p.participant_id)),
      responses: responses.filter((r) => keep(r.participant_id)),
      results: results.filter((r) => keep(r.participant_id)),
    };
  }, [participants, responses, results, incluyeSim]);

  const stats = useMemo(() => buildStats(filtered.participants, filtered.responses, filtered.results), [filtered]);

  return (
    <div className="admin-panel-pad" style={{ padding: "16px 24px" }}>
      {/* Controles (no imprimibles) */}
      <div className="no-print" style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 16, flexWrap: "wrap" }}>
        <button onClick={() => window.print()} style={btnPrimary}>
          Descargar informe (PDF)
        </button>
        <button onClick={fetchAll} style={btnSecondary}>Refrescar</button>
        <label style={{ fontSize: 12, color: "#374151", display: "flex", alignItems: "center", gap: 6 }}>
          <input type="checkbox" checked={incluyeSim} onChange={(e) => setIncluyeSim(e.target.checked)} />
          Incluir datos simulados (SIM-*)
        </label>
        <span style={{ fontSize: 11, color: "#6b7280" }}>
          Sugerencia: desde el dialogo de impresion de tu navegador escoge &quot;Guardar como PDF&quot;.
        </span>
      </div>

      {loading ? (
        <p style={{ textAlign: "center", padding: 40, color: "#9ca3af" }}>Cargando informe...</p>
      ) : stats.nTotal === 0 ? (
        <p style={{ textAlign: "center", padding: 40, color: "#9ca3af" }}>
          No hay datos todavia. Genera simulacion desde el tab &quot;Participantes&quot; para ver el informe.
        </p>
      ) : (
        <InformeDoc stats={stats} />
      )}

      {/* Estilos de impresion */}
      <style>{`
        @media print {
          .no-print { display: none !important; }
          body { background: #fff; }
          .informe-doc { padding: 0 !important; }
          .informe-section { break-inside: avoid; }
          .informe-chart { break-inside: avoid; }
          @page { size: A4; margin: 14mm; }
        }
      `}</style>
    </div>
  );
}

// ============================================
// Build stats
// ============================================
interface BuiltStats {
  nTotal: number;
  nA: number;
  nB: number;
  completadosPct: number;
  meta: { fechaInforme: string; rangoFechas: string };
  scoresA: number[];
  scoresB: number[];
  timesA: number[];
  timesB: number[];
  precA: number[];
  precB: number[];
  consultasA: number[];
  consultasB: number[];
  tareaCompletadaA: number;
  tareaCompletadaB: number;
  scoreAnalysis: GroupComparison | null;
  timeAnalysis: GroupComparison | null;
  precisionAnalysis: GroupComparison | null;
  dimScoresA: Map<string, number[]>;
  dimScoresB: Map<string, number[]>;
  itemAciertoA: Map<number, number>;
  itemAciertoB: Map<number, number>;
  tamDescA: Record<string, DescriptiveStats>;
  tamDescB: Record<string, DescriptiveStats>;
  tamAnalysis: Record<string, GroupComparison | null>;
  cronbachTAM: { alpha: number; interpretation: string } | null;
  kr20TCH: { kr20: number; interpretation: string; k: number; n: number } | null;
  satisfaccionB: number;
  tamIndividualsB: Array<{ up: number; fup: number; iuf: number; sg: number }>;
  openResponsesA: string[];
  openResponsesB: string[];
}

const TAM_PREFIXES = ["up", "fup", "iuf", "sg"] as const;
const TAM_COUNTS: Record<string, number> = { up: 6, fup: 5, iuf: 3, sg: 3 };

function tamAvg(r: Result, prefix: string, count: number): number | null {
  let sum = 0, valid = 0;
  for (let i = 1; i <= count; i++) {
    const v = (r as unknown as Record<string, number | null>)[`${prefix}${i}`];
    if (v != null) { sum += v; valid++; }
  }
  return valid === count ? sum / count : null;
}

function buildStats(participants: Participant[], responses: Response[], results: Result[]): BuiltStats {
  const gA = results.filter((r) => r.grupo === "A");
  const gB = results.filter((r) => r.grupo === "B");

  const scoresA = gA.map((r) => r.test_score).filter((v): v is number => v != null);
  const scoresB = gB.map((r) => r.test_score).filter((v): v is number => v != null);
  const timesA = gA.map((r) => r.time_minutes).filter((v): v is number => v != null);
  const timesB = gB.map((r) => r.time_minutes).filter((v): v is number => v != null);
  const precA = gA.map((r) => r.test_precision).filter((v): v is number => v != null);
  const precB = gB.map((r) => r.test_precision).filter((v): v is number => v != null);
  const consultasA = gA.map((r) => r.num_consultas).filter((v): v is number => v != null);
  const consultasB = gB.map((r) => r.num_consultas).filter((v): v is number => v != null);

  const dimScoresA = new Map<string, number[]>();
  const dimScoresB = new Map<string, number[]>();
  const itemAciertoA = new Map<number, number>();
  const itemAciertoB = new Map<number, number>();

  const respByParticipant = new Map<string, Response[]>();
  for (const r of responses) {
    const arr = respByParticipant.get(r.participant_id) ?? [];
    arr.push(r);
    respByParticipant.set(r.participant_id, arr);
  }

  const partsById = new Map(participants.map((p) => [p.participant_id, p]));

  for (const [pid, resps] of respByParticipant.entries()) {
    const grupo = partsById.get(pid)?.grupo;
    if (!grupo) continue;
    const byDim = new Map<string, number>();
    for (const r of resps) {
      if (r.puntaje != null) {
        byDim.set(r.dimension, (byDim.get(r.dimension) ?? 0) + Number(r.puntaje));
      }
    }
    const target = grupo === "A" ? dimScoresA : dimScoresB;
    for (const [dim, total] of byDim.entries()) {
      const arr = target.get(dim) ?? [];
      arr.push(total);
      target.set(dim, arr);
    }
  }

  for (const item of TEST_ITEMS) {
    const respsItem = responses.filter((r) => r.item_number === item.number && r.puntaje != null);
    const byGrupo = (g: "A" | "B") => respsItem.filter((r) => partsById.get(r.participant_id)?.grupo === g);
    const aArr = byGrupo("A");
    const bArr = byGrupo("B");
    const aAcierto = aArr.length > 0 ? aArr.filter((r) => Number(r.puntaje) >= 5).length / aArr.length : 0;
    const bAcierto = bArr.length > 0 ? bArr.filter((r) => Number(r.puntaje) >= 5).length / bArr.length : 0;
    itemAciertoA.set(item.number, aAcierto);
    itemAciertoB.set(item.number, bAcierto);
  }

  const tamDescA: Record<string, DescriptiveStats> = {};
  const tamDescB: Record<string, DescriptiveStats> = {};
  const tamAnalysis: Record<string, GroupComparison | null> = {};
  for (const pre of TAM_PREFIXES) {
    const avgsA = gA.map((r) => tamAvg(r, pre, TAM_COUNTS[pre])).filter((v): v is number => v != null);
    const avgsB = gB.map((r) => tamAvg(r, pre, TAM_COUNTS[pre])).filter((v): v is number => v != null);
    tamDescA[pre] = descriptive(avgsA);
    tamDescB[pre] = descriptive(avgsB);
    tamAnalysis[pre] = avgsA.length >= 3 && avgsB.length >= 3 ? compareGroups(avgsA, avgsB) : null;
  }

  const sgB = gB.map((r) => tamAvg(r, "sg", 3)).filter((v): v is number => v != null);
  const satisfaccionB = sgB.length > 0 ? (sgB.filter((v) => v >= 4).length / sgB.length) * 100 : 0;

  // Cronbach sobre items crudos del TAM (B)
  const tamCrudos = gB
    .map((r) => {
      const items = [r.up1, r.up2, r.up3, r.up4, r.up5, r.up6, r.fup1, r.fup2, r.fup3, r.fup4, r.fup5, r.iuf1, r.iuf2, r.iuf3, r.sg1, r.sg2, r.sg3];
      return items.every((v) => v != null) ? (items as number[]) : null;
    })
    .filter((v): v is number[] => v != null);
  const cronbachTAM = tamCrudos.length >= 3 ? cronbachAlpha(tamCrudos) : null;

  // KR-20 TC-H: matriz dicotomizada (puntaje==5 -> 1, else 0) por participante por item
  const partsConTest = participants.filter((p) => (respByParticipant.get(p.participant_id)?.length ?? 0) === TEST_ITEMS.length);
  const kr20Matrix: number[][] = partsConTest.map((p) => {
    const resps = respByParticipant.get(p.participant_id) ?? [];
    return TEST_ITEMS.map((it) => {
      const r = resps.find((x) => x.item_number === it.number);
      return r && Number(r.puntaje) >= 5 ? 1 : 0;
    });
  });
  const kr20TCH = kr20Matrix.length >= 3 ? kr20(kr20Matrix) : null;

  const tamIndividualsB = gB
    .map((r) => {
      const up = tamAvg(r, "up", 6);
      const fup = tamAvg(r, "fup", 5);
      const iuf = tamAvg(r, "iuf", 3);
      const sg = tamAvg(r, "sg", 3);
      if (up == null || fup == null || iuf == null || sg == null) return null;
      return { up, fup, iuf, sg };
    })
    .filter((v): v is { up: number; fup: number; iuf: number; sg: number } => v != null);

  const fechas = participants.map((p) => p.registrado_at).filter((v): v is string => !!v).sort();
  const rangoFechas = fechas.length > 0
    ? `${new Date(fechas[0]).toLocaleDateString("es-EC")} a ${new Date(fechas[fechas.length - 1]).toLocaleDateString("es-EC")}`
    : "—";

  const tareaA = gA.filter((r) => r.tarea_completada).length;
  const tareaB = gB.filter((r) => r.tarea_completada).length;

  const completados = participants.filter((p) => p.estado === "completado").length;

  return {
    nTotal: participants.length,
    nA: gA.length,
    nB: gB.length,
    completadosPct: participants.length > 0 ? (completados / participants.length) * 100 : 0,
    meta: { fechaInforme: new Date().toLocaleDateString("es-EC"), rangoFechas },
    scoresA, scoresB, timesA, timesB, precA, precB, consultasA, consultasB,
    tareaCompletadaA: gA.length > 0 ? (tareaA / gA.length) * 100 : 0,
    tareaCompletadaB: gB.length > 0 ? (tareaB / gB.length) * 100 : 0,
    scoreAnalysis: scoresA.length >= 3 && scoresB.length >= 3 ? compareGroups(scoresA, scoresB) : null,
    timeAnalysis: timesA.length >= 3 && timesB.length >= 3 ? compareGroups(timesA, timesB) : null,
    precisionAnalysis: precA.length >= 3 && precB.length >= 3 ? compareGroups(precA, precB) : null,
    dimScoresA, dimScoresB,
    itemAciertoA, itemAciertoB,
    tamDescA, tamDescB, tamAnalysis,
    cronbachTAM, kr20TCH,
    satisfaccionB,
    tamIndividualsB,
    openResponsesA: gA.map((r) => r.open_response).filter((v): v is string => !!v),
    openResponsesB: gB.map((r) => r.open_response).filter((v): v is string => !!v),
  };
}

// ============================================
// Informe Doc (renderizable + imprimible)
// ============================================
function InformeDoc({ stats }: { stats: BuiltStats }) {
  return (
    <div className="informe-doc" style={{ background: "#fff", padding: 32, borderRadius: 12, boxShadow: "0 1px 3px rgba(0,0,0,0.06)", fontFamily: "system-ui, sans-serif" }}>
      {/* Portada */}
      <header className="informe-section" style={{ borderBottom: "2px solid #6366f1", paddingBottom: 16, marginBottom: 24 }}>
        <p style={{ fontSize: 11, color: "#6366f1", fontWeight: 700, letterSpacing: "0.1em", margin: 0 }}>
          INFORME DE EVALUACION — CAMPUSBOT UTI
        </p>
        <h1 style={{ fontSize: 22, fontWeight: 800, color: "#111827", margin: "6px 0 4px" }}>
          Comparacion cuasiexperimental: Chatbot vs. Instructivos PDF
        </h1>
        <p style={{ fontSize: 13, color: "#6b7280", margin: 0 }}>
          Homologacion de estudios | Universidad Tecnologica Indoamerica
        </p>
        <div style={{ display: "flex", gap: 24, marginTop: 10, fontSize: 12, color: "#374151" }}>
          <div><strong>Fecha informe:</strong> {stats.meta.fechaInforme}</div>
          <div><strong>Periodo:</strong> {stats.meta.rangoFechas}</div>
          <div><strong>N total:</strong> {stats.nTotal} (A={stats.nA}, B={stats.nB})</div>
        </div>
      </header>

      {/* Resumen ejecutivo */}
      <Section title="1. Resumen ejecutivo">
        <p style={pStyle}>
          Estudio cuasiexperimental con dos grupos: Grupo A consulta la homologacion
          usando instructivos PDF (<em>canal actual</em>); Grupo B usa CampusBot, un
          asistente virtual especializado. Se midieron tres indicadores: comprension
          del proceso (test TC-H de 20 items, escala 0–100), tiempo de consulta (min)
          y aceptacion tecnologica (TAM, 17 items Likert 1–5).
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 10, marginTop: 12 }}>
          <Card label="N total" value={stats.nTotal} color="#374151" />
          <Card label="Completados" value={`${stats.completadosPct.toFixed(0)}%`} color="#10b981" />
          {stats.scoreAnalysis && <Card label="Score A / B" value={`${stats.scoreAnalysis.descA.mean.toFixed(1)} / ${stats.scoreAnalysis.descB.mean.toFixed(1)}`} color="#2563eb" />}
          {stats.timeAnalysis && <Card label="Tiempo A / B (min)" value={`${stats.timeAnalysis.descA.mean.toFixed(1)} / ${stats.timeAnalysis.descB.mean.toFixed(1)}`} color="#4f46e5" />}
          {stats.scoreAnalysis && <Card label="d de Cohen (score)" value={stats.scoreAnalysis.cohenD.d.toFixed(2)} color={Math.abs(stats.scoreAnalysis.cohenD.d) >= 0.8 ? "#10b981" : "#d97706"} />}
          {stats.timeAnalysis && <Card label="Reduc. tiempo" value={`${Math.abs(stats.timeAnalysis.percentReduction).toFixed(1)}%`} color={stats.timeAnalysis.percentReduction > 40 ? "#10b981" : "#ef4444"} />}
          <Card label="Satisfechos B (≥4/5)" value={`${stats.satisfaccionB.toFixed(0)}%`} color={stats.satisfaccionB >= 80 ? "#10b981" : "#ef4444"} />
          {stats.kr20TCH && <Card label="KR-20 TC-H" value={stats.kr20TCH.kr20.toFixed(2)} color={stats.kr20TCH.kr20 >= 0.7 ? "#10b981" : "#ef4444"} />}
          {stats.cronbachTAM && <Card label="α Cronbach TAM" value={stats.cronbachTAM.alpha.toFixed(2)} color={stats.cronbachTAM.alpha >= 0.7 ? "#10b981" : "#ef4444"} />}
        </div>
      </Section>

      {/* Comprensión */}
      <Section title="2. Indicador OE2: Comprension del proceso (Test TC-H)">
        {stats.scoreAnalysis ? (
          <>
            <DescTable labelA="Grupo A (PDFs)" labelB="Grupo B (Chatbot)" analysis={stats.scoreAnalysis} />
            <div className="informe-chart">
              <Histogram titleA="Grupo A — puntaje" titleB="Grupo B — puntaje"
                dataA={stats.scoresA} dataB={stats.scoresB} min={0} max={100} bins={10} />
            </div>
            <InferenceBox analysis={stats.scoreAnalysis} label="puntaje del test" />
          </>
        ) : (
          <p style={pStyle}>Se necesitan al menos 3 participantes en cada grupo con puntaje registrado.</p>
        )}
      </Section>

      {/* Dimensiones */}
      <Section title="2.1 Desglose por dimension (TC-H)">
        <DimBreakdown dimScoresA={stats.dimScoresA} dimScoresB={stats.dimScoresB} />
      </Section>

      {/* Items — % acierto */}
      <Section title="2.2 Porcentaje de acierto por item">
        <ItemBreakdown itemsA={stats.itemAciertoA} itemsB={stats.itemAciertoB} />
      </Section>

      {/* Tiempo */}
      <Section title="3. Indicador OE2: Tiempo de consulta">
        {stats.timeAnalysis ? (
          <>
            <DescTable labelA="Grupo A (PDFs)" labelB="Grupo B (Chatbot)" analysis={stats.timeAnalysis} unit="min" />
            <div className="informe-chart">
              <BoxPlotDual labelA="Grupo A" labelB="Grupo B" dataA={stats.timesA} dataB={stats.timesB} unit="min" />
            </div>
            <p style={pStyle}>
              La reduccion relativa es de <strong>{Math.abs(stats.timeAnalysis.percentReduction).toFixed(1)}%</strong>.{" "}
              El indicador del OE2 (meta ≥40%) {Math.abs(stats.timeAnalysis.percentReduction) >= 40 ? "SE CUMPLE." : "NO se cumple aun."}
            </p>
            <InferenceBox analysis={stats.timeAnalysis} label="tiempo de consulta" />
          </>
        ) : (
          <p style={pStyle}>Datos de tiempo insuficientes.</p>
        )}
      </Section>

      {/* TAM */}
      <Section title="4. Indicador OE3: Aceptacion tecnologica (TAM)">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 12, marginTop: 10 }}>
          {TAM_PREFIXES.map((pre) => (
            <TamCard key={pre} label={TAM_LABELS[pre]} descA={stats.tamDescA[pre]} descB={stats.tamDescB[pre]} analysis={stats.tamAnalysis[pre]} />
          ))}
        </div>
        <p style={pStyle}>
          Porcentaje de participantes del Grupo B con satisfaccion general ≥ 4/5:{" "}
          <strong>{stats.satisfaccionB.toFixed(1)}%</strong>.{" "}
          Indicador del OE3 (meta ≥80%): {stats.satisfaccionB >= 80 ? "SE CUMPLE." : "NO se cumple aun."}
        </p>
      </Section>

      {/* Confiabilidad */}
      <Section title="5. Confiabilidad de instrumentos">
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div style={{ background: "#f9fafb", padding: 14, borderRadius: 8, border: "1px solid #e5e7eb" }}>
            <p style={{ fontSize: 11, color: "#6b7280", marginTop: 0, marginBottom: 4, fontWeight: 600 }}>KR-20 — TEST TC-H</p>
            {stats.kr20TCH ? (
              <>
                <div style={{ fontSize: 28, fontWeight: 800, color: stats.kr20TCH.kr20 >= 0.7 ? "#10b981" : "#ef4444" }}>
                  {stats.kr20TCH.kr20.toFixed(3)}
                </div>
                <div style={{ fontSize: 12, color: "#374151" }}>{stats.kr20TCH.interpretation}</div>
                <div style={{ fontSize: 11, color: "#9ca3af" }}>
                  k = {stats.kr20TCH.k} items · N = {stats.kr20TCH.n} participantes
                </div>
              </>
            ) : <p style={{ fontSize: 12, color: "#6b7280" }}>Datos insuficientes (se necesita ≥3 test completos).</p>}
          </div>
          <div style={{ background: "#f9fafb", padding: 14, borderRadius: 8, border: "1px solid #e5e7eb" }}>
            <p style={{ fontSize: 11, color: "#6b7280", marginTop: 0, marginBottom: 4, fontWeight: 600 }}>ALPHA DE CRONBACH — TAM (grupo B)</p>
            {stats.cronbachTAM ? (
              <>
                <div style={{ fontSize: 28, fontWeight: 800, color: stats.cronbachTAM.alpha >= 0.7 ? "#10b981" : "#ef4444" }}>
                  {stats.cronbachTAM.alpha.toFixed(3)}
                </div>
                <div style={{ fontSize: 12, color: "#374151" }}>{stats.cronbachTAM.interpretation}</div>
                <div style={{ fontSize: 11, color: "#9ca3af" }}>17 items · N Grupo B con TAM completo</div>
              </>
            ) : <p style={{ fontSize: 12, color: "#6b7280" }}>Datos insuficientes.</p>}
          </div>
        </div>
      </Section>

      {/* APA */}
      <Section title="6. Reporte APA (recortable)">
        <div style={{ background: "#fefce8", border: "1px solid #fde68a", borderRadius: 8, padding: 14, fontSize: 13, lineHeight: 1.7, color: "#78350f" }}>
          {stats.scoreAnalysis && stats.scoreAnalysis.isNormal && stats.scoreAnalysis.tTest ? (
            <p>
              &quot;El Grupo B (chatbot) obtuvo un puntaje promedio en el test de comprension de M = {stats.scoreAnalysis.descB.mean.toFixed(2)} (DE = {stats.scoreAnalysis.descB.stdDev.toFixed(2)}), significativamente{" "}
              {stats.scoreAnalysis.tTest.significant ? "distinto" : "similar"} al Grupo A (M = {stats.scoreAnalysis.descA.mean.toFixed(2)}, DE = {stats.scoreAnalysis.descA.stdDev.toFixed(2)}); t({stats.scoreAnalysis.tTest.df.toFixed(0)}) = {Math.abs(stats.scoreAnalysis.tTest.t).toFixed(2)}, p = {pFmt(stats.scoreAnalysis.tTest.p)}, d = {stats.scoreAnalysis.cohenD.d.toFixed(2)} ({stats.scoreAnalysis.cohenD.interpretation.toLowerCase()}).&quot;
            </p>
          ) : stats.scoreAnalysis && stats.scoreAnalysis.mannWhitney ? (
            <p>
              &quot;Se aplico la prueba U de Mann-Whitney dada la no normalidad de la distribucion. El Grupo B (Mdn = {stats.scoreAnalysis.descB.median.toFixed(1)}) obtuvo puntajes{" "}
              {stats.scoreAnalysis.mannWhitney.significant ? "significativamente distintos" : "no significativamente distintos"} al Grupo A (Mdn = {stats.scoreAnalysis.descA.median.toFixed(1)}); U = {stats.scoreAnalysis.mannWhitney.U.toFixed(0)}, z = {Math.abs(stats.scoreAnalysis.mannWhitney.z).toFixed(2)}, p = {pFmt(stats.scoreAnalysis.mannWhitney.p)}, r = {stats.scoreAnalysis.mannWhitney.r.toFixed(2)}.&quot;
            </p>
          ) : null}
          {stats.timeAnalysis && (
            <p>
              &quot;El tiempo promedio de consulta fue {stats.timeAnalysis.descA.mean.toFixed(1)} min en el Grupo A y {stats.timeAnalysis.descB.mean.toFixed(1)} min en el Grupo B, lo que representa una reduccion del {Math.abs(stats.timeAnalysis.percentReduction).toFixed(1)}%{Math.abs(stats.timeAnalysis.percentReduction) >= 40 ? ", cumpliendo el indicador del OE2 (≥40%)" : ""}.&quot;
            </p>
          )}
          {stats.satisfaccionB > 0 && (
            <p>
              &quot;El {stats.satisfaccionB.toFixed(1)}% de los participantes del Grupo B reporto un nivel de satisfaccion ≥ 4/5 con el asistente virtual{stats.satisfaccionB >= 80 ? ", cumpliendo el indicador del OE3 (≥80%)" : ""}.&quot;
            </p>
          )}
          {stats.kr20TCH && stats.cronbachTAM && (
            <p>
              &quot;La confiabilidad del instrumento TC-H fue KR-20 = {stats.kr20TCH.kr20.toFixed(2)} ({stats.kr20TCH.interpretation.toLowerCase()}) y la del cuestionario TAM α = {stats.cronbachTAM.alpha.toFixed(2)} ({stats.cronbachTAM.interpretation.toLowerCase()}).&quot;
            </p>
          )}
        </div>
      </Section>

      {/* Respuestas abiertas */}
      {(stats.openResponsesA.length > 0 || stats.openResponsesB.length > 0) && (
        <Section title="7. Respuestas abiertas (pregunta cualitativa)">
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <OpenList title="Grupo A (PDFs)" items={stats.openResponsesA} />
            <OpenList title="Grupo B (Chatbot)" items={stats.openResponsesB} />
          </div>
        </Section>
      )}

      {/* Conclusiones */}
      <Section title="8. Interpretacion y recomendaciones">
        <ul style={{ fontSize: 13, color: "#374151", lineHeight: 1.7, paddingLeft: 20 }}>
          {stats.scoreAnalysis && (
            <li>
              Comprension (TC-H): <strong>{stats.scoreAnalysis.cohenD.interpretation}</strong> efecto (d = {stats.scoreAnalysis.cohenD.d.toFixed(2)}).{" "}
              {stats.scoreAnalysis.cohenD.d > 0 ? "B supera a A." : "A supera a B."}
            </li>
          )}
          {stats.timeAnalysis && (
            <li>
              Tiempo: reduccion de {Math.abs(stats.timeAnalysis.percentReduction).toFixed(1)}% en el Grupo B.{" "}
              {Math.abs(stats.timeAnalysis.percentReduction) >= 40 ? "CUMPLE" : "NO cumple aun"} la meta OE2 (≥40%).
            </li>
          )}
          <li>
            Satisfaccion (TAM SG): {stats.satisfaccionB.toFixed(1)}% del grupo B reporta ≥4/5.{" "}
            {stats.satisfaccionB >= 80 ? "CUMPLE" : "NO cumple aun"} la meta OE3 (≥80%).
          </li>
          {stats.kr20TCH && stats.kr20TCH.kr20 < 0.7 && (
            <li style={{ color: "#b91c1c" }}>
              KR-20 del test TC-H {stats.kr20TCH.kr20.toFixed(2)} {"<"} 0.70 — revisar items con bajo discriminador antes de aplicar en pretest final.
            </li>
          )}
          {stats.cronbachTAM && stats.cronbachTAM.alpha < 0.7 && (
            <li style={{ color: "#b91c1c" }}>
              Alpha de Cronbach TAM {stats.cronbachTAM.alpha.toFixed(2)} {"<"} 0.70 — considerar revisar items o aumentar N.
            </li>
          )}
        </ul>
      </Section>

      <footer style={{ borderTop: "1px solid #e5e7eb", paddingTop: 10, marginTop: 20, fontSize: 10, color: "#9ca3af", textAlign: "center" }}>
        Informe generado automaticamente por CampusBot UTI · Panel de Homologaciones ·{" "}
        {stats.meta.fechaInforme}
      </footer>
    </div>
  );
}

// ============================================
// Sub-components
// ============================================
const TAM_LABELS: Record<string, string> = {
  up: "Utilidad Percibida (UP)",
  fup: "Facilidad de Uso (FUP)",
  iuf: "Intencion de Uso Futuro (IUF)",
  sg: "Satisfaccion General (SG)",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="informe-section" style={{ marginBottom: 26 }}>
      <h2 style={{ fontSize: 15, fontWeight: 700, color: "#111827", borderLeft: "3px solid #6366f1", paddingLeft: 8, margin: "0 0 10px" }}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Card({ label, value, color }: { label: string; value: string | number; color: string }) {
  return (
    <div style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 8, padding: "10px 12px" }}>
      <div style={{ fontSize: 18, fontWeight: 800, color }}>{value}</div>
      <div style={{ fontSize: 10, color: "#6b7280", marginTop: 2 }}>{label}</div>
    </div>
  );
}

function DescTable({ labelA, labelB, analysis, unit }: { labelA: string; labelB: string; analysis: GroupComparison; unit?: string }) {
  const rows: Array<[string, string, string]> = [
    ["N", String(analysis.descA.n), String(analysis.descB.n)],
    ["Media", analysis.descA.mean.toFixed(2), analysis.descB.mean.toFixed(2)],
    ["Mediana", analysis.descA.median.toFixed(2), analysis.descB.median.toFixed(2)],
    ["DE", analysis.descA.stdDev.toFixed(2), analysis.descB.stdDev.toFixed(2)],
    ["Min–Max", `${analysis.descA.min}–${analysis.descA.max}`, `${analysis.descB.min}–${analysis.descB.max}`],
    ["Q1 / Q3", `${analysis.descA.q1.toFixed(1)} / ${analysis.descA.q3.toFixed(1)}`, `${analysis.descB.q1.toFixed(1)} / ${analysis.descB.q3.toFixed(1)}`],
  ];
  return (
    <table style={tblStyle}>
      <thead>
        <tr>
          <th style={thStyle}>Estadistico{unit ? ` (${unit})` : ""}</th>
          <th style={thStyle}>{labelA}</th>
          <th style={thStyle}>{labelB}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([l, a, b]) => (
          <tr key={l}><td style={tdStyle}>{l}</td><td style={tdStyle}>{a}</td><td style={tdStyle}>{b}</td></tr>
        ))}
      </tbody>
    </table>
  );
}

function InferenceBox({ analysis, label }: { analysis: GroupComparison; label: string }) {
  const test = analysis.isNormal ? analysis.tTest : analysis.mannWhitney;
  const significant = test && "significant" in test ? test.significant : false;
  return (
    <div style={{
      display: "flex", gap: 16, marginTop: 10, padding: 10, borderRadius: 8,
      background: significant ? "#ecfdf5" : "#fef2f2", border: `1px solid ${significant ? "#bbf7d0" : "#fecaca"}`,
    }}>
      <div>
        <div style={{ fontSize: 11, color: "#6b7280" }}>Prueba</div>
        <div style={{ fontSize: 13, fontWeight: 600 }}>{analysis.isNormal ? "t de Welch" : "U de Mann-Whitney"}</div>
      </div>
      {analysis.isNormal && analysis.tTest ? (
        <>
          <div><div style={{ fontSize: 11, color: "#6b7280" }}>t</div><div style={{ fontSize: 13, fontWeight: 600 }}>{analysis.tTest.t.toFixed(3)}</div></div>
          <div><div style={{ fontSize: 11, color: "#6b7280" }}>gl</div><div style={{ fontSize: 13, fontWeight: 600 }}>{analysis.tTest.df.toFixed(1)}</div></div>
          <div><div style={{ fontSize: 11, color: "#6b7280" }}>p</div><div style={{ fontSize: 13, fontWeight: 600 }}>{pFmt(analysis.tTest.p)}</div></div>
        </>
      ) : analysis.mannWhitney ? (
        <>
          <div><div style={{ fontSize: 11, color: "#6b7280" }}>U</div><div style={{ fontSize: 13, fontWeight: 600 }}>{analysis.mannWhitney.U.toFixed(0)}</div></div>
          <div><div style={{ fontSize: 11, color: "#6b7280" }}>z</div><div style={{ fontSize: 13, fontWeight: 600 }}>{analysis.mannWhitney.z.toFixed(3)}</div></div>
          <div><div style={{ fontSize: 11, color: "#6b7280" }}>p</div><div style={{ fontSize: 13, fontWeight: 600 }}>{pFmt(analysis.mannWhitney.p)}</div></div>
        </>
      ) : null}
      <div><div style={{ fontSize: 11, color: "#6b7280" }}>d Cohen</div><div style={{ fontSize: 13, fontWeight: 600 }}>{analysis.cohenD.d.toFixed(2)} ({analysis.cohenD.interpretation})</div></div>
      <div style={{ marginLeft: "auto" }}>
        <div style={{ fontSize: 11, color: "#6b7280" }}>Decision (α=0.05)</div>
        <div style={{ fontSize: 13, fontWeight: 700, color: significant ? "#059669" : "#dc2626" }}>
          {significant ? "Significativo" : "No significativo"}
        </div>
      </div>
    </div>
  );
}

function TamCard({ label, descA, descB, analysis }: {
  label: string; descA: DescriptiveStats; descB: DescriptiveStats; analysis: GroupComparison | null;
}) {
  const maxVal = 5;
  const barA = (descA.mean / maxVal) * 100;
  const barB = (descB.mean / maxVal) * 100;
  return (
    <div style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 8, padding: 12 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: "#6b7280", marginBottom: 8 }}>{label.toUpperCase()}</div>
      <Bar label="A" pct={barA} color="#3b82f6" value={descA.mean.toFixed(2)} />
      <div style={{ height: 4 }} />
      <Bar label="B" pct={barB} color="#4f46e5" value={descB.mean.toFixed(2)} />
      <div style={{ marginTop: 8, fontSize: 10, color: "#6b7280" }}>
        {analysis ? <>d = {analysis.cohenD.d.toFixed(2)} ({analysis.cohenD.interpretation}) · p = {pFmt(analysis.isNormal && analysis.tTest ? analysis.tTest.p : analysis.mannWhitney?.p ?? 1)}</> : "Datos insuficientes"}
      </div>
    </div>
  );
}

function Bar({ label, pct, color, value }: { label: string; pct: number; color: string; value: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <span style={{ fontSize: 10, color: "#6b7280", width: 18 }}>{label}</span>
      <div style={{ flex: 1, background: "#e5e7eb", borderRadius: 4, height: 16, overflow: "hidden" }}>
        <div style={{ width: `${Math.max(pct, 2)}%`, height: "100%", background: color, borderRadius: 4, display: "flex", alignItems: "center", paddingLeft: 6 }}>
          <span style={{ fontSize: 10, fontWeight: 700, color: "#fff" }}>{value}</span>
        </div>
      </div>
    </div>
  );
}

function Histogram({ titleA, titleB, dataA, dataB, min, max, bins }: {
  titleA: string; titleB: string; dataA: number[]; dataB: number[]; min: number; max: number; bins: number;
}) {
  const width = 600, height = 160, padL = 36, padR = 8, padT = 10, padB = 24;
  const binSize = (max - min) / bins;
  const countsA = Array(bins).fill(0);
  const countsB = Array(bins).fill(0);
  for (const v of dataA) countsA[Math.min(Math.floor((v - min) / binSize), bins - 1)]++;
  for (const v of dataB) countsB[Math.min(Math.floor((v - min) / binSize), bins - 1)]++;
  const maxCount = Math.max(...countsA, ...countsB, 1);
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const barW = plotW / bins;

  return (
    <div style={{ marginTop: 10, background: "#fff", padding: 12, border: "1px solid #e5e7eb", borderRadius: 8 }}>
      <div style={{ display: "flex", gap: 16, fontSize: 11, color: "#6b7280", marginBottom: 6 }}>
        <span><span style={{ display: "inline-block", width: 10, height: 10, background: "#3b82f6", borderRadius: 2, marginRight: 4 }} />{titleA}</span>
        <span><span style={{ display: "inline-block", width: 10, height: 10, background: "#4f46e5", borderRadius: 2, marginRight: 4 }} />{titleB}</span>
      </div>
      <svg width={width} height={height} style={{ maxWidth: "100%", height: "auto" }}>
        {/* ejes */}
        <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT + plotH} stroke="#d1d5db" />
        <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#d1d5db" />
        {/* barras */}
        {countsA.map((c, i) => (
          <rect key={`a${i}`} x={padL + i * barW + 1} y={padT + plotH - (c / maxCount) * plotH}
            width={barW / 2 - 1} height={(c / maxCount) * plotH} fill="#3b82f6" opacity={0.8} />
        ))}
        {countsB.map((c, i) => (
          <rect key={`b${i}`} x={padL + i * barW + barW / 2} y={padT + plotH - (c / maxCount) * plotH}
            width={barW / 2 - 1} height={(c / maxCount) * plotH} fill="#4f46e5" opacity={0.8} />
        ))}
        {/* labels eje X */}
        {Array.from({ length: bins + 1 }).map((_, i) => (
          <text key={`lx${i}`} x={padL + i * barW} y={padT + plotH + 14} fontSize={9} fill="#6b7280" textAnchor="middle">
            {(min + i * binSize).toFixed(0)}
          </text>
        ))}
        {/* labels eje Y */}
        {[0, 0.5, 1].map((t) => (
          <text key={`ly${t}`} x={padL - 4} y={padT + plotH - t * plotH + 3} fontSize={9} fill="#6b7280" textAnchor="end">
            {Math.round(t * maxCount)}
          </text>
        ))}
      </svg>
    </div>
  );
}

function DimBreakdown({ dimScoresA, dimScoresB }: { dimScoresA: Map<string, number[]>; dimScoresB: Map<string, number[]> }) {
  const dims: Array<{ code: string; label: string }> = [
    { code: "D1", label: "D1. Requisitos y documentacion" },
    { code: "D2", label: "D2. Mecanismos de homologacion" },
    { code: "D3", label: "D3. Procedimiento paso a paso" },
    { code: "D4", label: "D4. Plazos y costos" },
    { code: "D5", label: "D5. Normativa y casos especiales" },
  ];
  // Cada dimension tiene diferente numero de items; el puntaje max varia
  const maxPerDim: Record<string, number> = { D1: 25, D2: 20, D3: 20, D4: 15, D5: 20 };
  return (
    <div style={{ marginTop: 6 }}>
      {dims.map(({ code, label }) => {
        const a = dimScoresA.get(code) ?? [];
        const b = dimScoresB.get(code) ?? [];
        const mA = a.length > 0 ? a.reduce((s, v) => s + v, 0) / a.length : 0;
        const mB = b.length > 0 ? b.reduce((s, v) => s + v, 0) / b.length : 0;
        const max = maxPerDim[code] ?? 25;
        return (
          <div key={code} style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 4 }}>{label}</div>
            <Bar label="A" pct={(mA / max) * 100} color="#3b82f6" value={`${mA.toFixed(1)}/${max}`} />
            <div style={{ height: 3 }} />
            <Bar label="B" pct={(mB / max) * 100} color="#4f46e5" value={`${mB.toFixed(1)}/${max}`} />
          </div>
        );
      })}
    </div>
  );
}

function ItemBreakdown({ itemsA, itemsB }: { itemsA: Map<number, number>; itemsB: Map<number, number> }) {
  return (
    <table style={tblStyle}>
      <thead>
        <tr>
          <th style={thStyle}>#</th>
          <th style={thStyle}>Dim</th>
          <th style={thStyle}>Tipo</th>
          <th style={thStyle}>% acierto A</th>
          <th style={thStyle}>% acierto B</th>
          <th style={thStyle}>Dif</th>
        </tr>
      </thead>
      <tbody>
        {TEST_ITEMS.map((it) => {
          const a = (itemsA.get(it.number) ?? 0) * 100;
          const b = (itemsB.get(it.number) ?? 0) * 100;
          const dif = b - a;
          return (
            <tr key={it.number}>
              <td style={tdStyle}>{it.number}</td>
              <td style={tdStyle}>{it.dimension}</td>
              <td style={tdStyle}>{it.tipo}</td>
              <td style={tdStyle}>{a.toFixed(0)}%</td>
              <td style={tdStyle}>{b.toFixed(0)}%</td>
              <td style={{ ...tdStyle, fontWeight: 600, color: dif > 5 ? "#10b981" : dif < -5 ? "#ef4444" : "#6b7280" }}>
                {dif >= 0 ? "+" : ""}{dif.toFixed(0)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function BoxPlotDual({ labelA, labelB, dataA, dataB, unit }: { labelA: string; labelB: string; dataA: number[]; dataB: number[]; unit: string }) {
  const a = descriptive(dataA);
  const b = descriptive(dataB);
  const min = Math.min(a.min, b.min, 0);
  const max = Math.max(a.max, b.max, 1);
  const width = 600, height = 140, padL = 60, padR = 20, padT = 16, padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const scale = (v: number) => padL + ((v - min) / (max - min)) * plotW;
  const row = (y: number, d: DescriptiveStats, color: string, label: string) => (
    <>
      <text x={padL - 8} y={y + 4} fontSize={11} fill="#374151" textAnchor="end">{label}</text>
      <line x1={scale(d.min)} y1={y} x2={scale(d.max)} y2={y} stroke={color} strokeWidth={1.5} />
      <line x1={scale(d.min)} y1={y - 6} x2={scale(d.min)} y2={y + 6} stroke={color} strokeWidth={1.5} />
      <line x1={scale(d.max)} y1={y - 6} x2={scale(d.max)} y2={y + 6} stroke={color} strokeWidth={1.5} />
      <rect x={scale(d.q1)} y={y - 12} width={scale(d.q3) - scale(d.q1)} height={24} fill={color} opacity={0.25} stroke={color} />
      <line x1={scale(d.median)} y1={y - 12} x2={scale(d.median)} y2={y + 12} stroke={color} strokeWidth={2.5} />
      <circle cx={scale(d.mean)} cy={y} r={3} fill={color} />
    </>
  );
  return (
    <div style={{ marginTop: 8, background: "#fff", padding: 12, border: "1px solid #e5e7eb", borderRadius: 8 }}>
      <svg width={width} height={height} style={{ maxWidth: "100%", height: "auto" }}>
        {row(padT + plotH * 0.3, a, "#3b82f6", labelA)}
        {row(padT + plotH * 0.7, b, "#4f46e5", labelB)}
        <line x1={padL} y1={height - padB + 2} x2={padL + plotW} y2={height - padB + 2} stroke="#d1d5db" />
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const x = padL + t * plotW;
          const value = min + t * (max - min);
          return (
            <g key={t}>
              <line x1={x} y1={height - padB + 2} x2={x} y2={height - padB + 6} stroke="#9ca3af" />
              <text x={x} y={height - padB + 18} fontSize={9} fill="#6b7280" textAnchor="middle">{value.toFixed(1)} {unit}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function OpenList({ title, items }: { title: string; items: string[] }) {
  return (
    <div style={{ background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 8, padding: 12 }}>
      <div style={{ fontSize: 11, color: "#6b7280", fontWeight: 700, marginBottom: 6 }}>{title.toUpperCase()} · N = {items.length}</div>
      <ul style={{ margin: 0, paddingLeft: 20, fontSize: 12, color: "#374151", lineHeight: 1.5 }}>
        {items.slice(0, 12).map((t, i) => <li key={i} style={{ marginBottom: 4 }}>{t}</li>)}
        {items.length > 12 && <li style={{ color: "#9ca3af" }}>... y {items.length - 12} mas.</li>}
      </ul>
    </div>
  );
}

function pFmt(p: number): string {
  if (p < 0.001) return "< .001";
  return p.toFixed(3).replace(/^0/, "");
}

const pStyle: React.CSSProperties = { fontSize: 13, color: "#374151", lineHeight: 1.6, margin: "0 0 8px" };
const tblStyle: React.CSSProperties = {
  width: "100%", borderCollapse: "collapse", background: "#fff",
  borderRadius: 6, overflow: "hidden", border: "1px solid #e5e7eb", marginTop: 6,
};
const thStyle: React.CSSProperties = {
  textAlign: "left", padding: "6px 8px", fontSize: 10, fontWeight: 700,
  color: "#6b7280", textTransform: "uppercase", letterSpacing: "0.5px",
  borderBottom: "1px solid #e5e7eb", background: "#f9fafb",
};
const tdStyle: React.CSSProperties = { padding: "6px 8px", fontSize: 12, color: "#374151", borderBottom: "1px solid #f3f4f6" };
const btnPrimary: React.CSSProperties = {
  padding: "10px 18px", borderRadius: 8, border: "none", background: "#6366f1",
  color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
};
const btnSecondary: React.CSSProperties = {
  padding: "10px 14px", borderRadius: 8, border: "1px solid #e5e7eb",
  background: "#fff", color: "#6b7280", fontSize: 13, cursor: "pointer", fontFamily: "inherit",
};
