/**
 * Motor de análisis del estudio (rediseño 2026-06-22, diseño intra-sujeto).
 * Calcula el informe a partir de las filas crudas: descriptiva + comparación pareada.
 * Sin estadística inferencial pesada (ver lib/statistics.ts).
 */

import { mean, median, pairedComparison, agreementPct, type PairedComparison } from "./statistics";
import { interpretarSUS } from "./sus-items";
import { TAM_ITEMS } from "./tam-items";
import { coberturaClaves, contarPalabras } from "./eval-tareas";

export interface TaskRow {
  participant_id: string;
  tarea_id: string;
  canal: "pdf" | "campusbot";
  tiempo_seg: number | null;
  respuesta?: string | null;
  acierto: boolean | null;
}
export interface SusRow {
  participant_id: string;
  puntaje: number | null;
}
export interface ResultRow {
  participant_id: string;
  pref_rapidez?: string | null;
  pref_seguridad?: string | null;
  pref_futuro?: string | null;
  [k: string]: unknown; // up1..sg3
}

export interface EficienciaCanal {
  n: number;
  tiempoMedia: number;
  tiempoMediana: number;
  aciertos: number;
  total: number;
  precisionPct: number;
  palabrasMedia: number;   // detalle: palabras promedio de la respuesta
  vaciasPct: number;       // % de respuestas vacías (abandono de la tarea)
  coberturaPct: number;    // % promedio de ideas clave incluidas (calidad)
}

export interface PrefConteo {
  pdf: number;
  campusbot: number;
  igual: number;
}

export interface Informe {
  nParticipantes: number;
  eficiencia: { pdf: EficienciaCanal; campusbot: EficienciaCanal };
  comparacionTiempo: PairedComparison;
  sus: { n: number; media: number; interpretacion: string };
  tam: { porSubescala: Record<string, { media: number; acuerdoPct: number }> };
  preferencias: Record<"rapidez" | "seguridad" | "futuro", PrefConteo>;
}

/**
 * Coacciona a número. Postgres devuelve las columnas `numeric` como TEXTO
 * (p. ej. "82.00"), así que sin esto los tiempos/SUS/TAM se descartaban → 0.
 * null / "" / no numérico -> null (no se cuenta como 0).
 */
function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function eficienciaDe(rows: TaskRow[]): EficienciaCanal {
  const tiempos = rows.map((r) => num(r.tiempo_seg)).filter((t): t is number => t !== null);
  const corregidas = rows.filter((r) => r.acierto !== null && r.acierto !== undefined);
  const aciertos = corregidas.filter((r) => r.acierto === true).length;
  // Métricas de la respuesta (detalle, abandono, calidad) — automáticas.
  const palabras = rows.map((r) => contarPalabras(r.respuesta ?? ""));
  const vacias = rows.filter((r) => !(r.respuesta ?? "").trim()).length;
  const coberturas = rows.map((r) => coberturaClaves(r.tarea_id, r.respuesta ?? "") ?? 0); // vacía = 0
  return {
    n: rows.length,
    tiempoMedia: Math.round(mean(tiempos) * 100) / 100,
    tiempoMediana: Math.round(median(tiempos) * 100) / 100,
    aciertos,
    total: corregidas.length,
    precisionPct: corregidas.length ? Math.round((aciertos / corregidas.length) * 1000) / 10 : 0,
    palabrasMedia: Math.round(mean(palabras) * 10) / 10,
    vaciasPct: rows.length ? Math.round((vacias / rows.length) * 1000) / 10 : 0,
    coberturaPct: rows.length ? Math.round(mean(coberturas) * 1000) / 10 : 0,
  };
}

function conteoPref(results: ResultRow[], campo: string): PrefConteo {
  const c: PrefConteo = { pdf: 0, campusbot: 0, igual: 0 };
  for (const r of results) {
    const v = r[campo] as string | null | undefined;
    if (v === "pdf" || v === "campusbot" || v === "igual") c[v]++;
  }
  return c;
}

export function computeInforme(
  participantIds: string[],
  tasks: TaskRow[],
  sus: SusRow[],
  results: ResultRow[],
): Informe {
  // Eficiencia por canal (todas las tareas).
  const pdfRows = tasks.filter((t) => t.canal === "pdf");
  const botRows = tasks.filter((t) => t.canal === "campusbot");

  // Comparación pareada: tiempo medio por persona en cada canal (solo quien tiene ambos).
  const porPersona = new Map<string, { pdf: number[]; bot: number[] }>();
  for (const t of tasks) {
    const ts = num(t.tiempo_seg);
    if (ts === null) continue;
    const e = porPersona.get(t.participant_id) ?? { pdf: [], bot: [] };
    (t.canal === "pdf" ? e.pdf : e.bot).push(ts);
    porPersona.set(t.participant_id, e);
  }
  const tiempoPdf: number[] = [];
  const tiempoBot: number[] = [];
  for (const { pdf, bot } of porPersona.values()) {
    if (pdf.length && bot.length) {
      tiempoPdf.push(mean(pdf));
      tiempoBot.push(mean(bot));
    }
  }

  // SUS.
  const susScores = sus.map((s) => num(s.puntaje)).filter((p): p is number => p !== null);
  const susMedia = Math.round(mean(susScores) * 10) / 10;

  // TAM por subescala.
  const subescalas = Array.from(new Set(TAM_ITEMS.map((i) => i.subescala)));
  const porSubescala: Record<string, { media: number; acuerdoPct: number }> = {};
  for (const sub of subescalas) {
    const codigos = TAM_ITEMS.filter((i) => i.subescala === sub).map((i) => i.codigo.toLowerCase());
    const valores: number[] = [];
    for (const r of results) {
      for (const c of codigos) {
        const v = num(r[c]);
        if (v !== null) valores.push(v);
      }
    }
    porSubescala[sub] = {
      media: Math.round(mean(valores) * 100) / 100,
      acuerdoPct: agreementPct(valores),
    };
  }

  return {
    nParticipantes: participantIds.length,
    eficiencia: { pdf: eficienciaDe(pdfRows), campusbot: eficienciaDe(botRows) },
    comparacionTiempo: pairedComparison(tiempoPdf, tiempoBot),
    sus: { n: susScores.length, media: susMedia, interpretacion: susScores.length ? interpretarSUS(susMedia) : "—" },
    tam: { porSubescala },
    preferencias: {
      rapidez: conteoPref(results, "pref_rapidez"),
      seguridad: conteoPref(results, "pref_seguridad"),
      futuro: conteoPref(results, "pref_futuro"),
    },
  };
}
