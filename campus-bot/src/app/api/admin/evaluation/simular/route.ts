import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { TEST_ITEMS, type TestItem } from "@/lib/evaluacion-items";

async function verifyAdmin(req: NextRequest): Promise<{ email: string } | NextResponse> {
  const token = req.headers.get("authorization")?.replace("Bearer ", "");
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  return { email: data.user.email ?? data.user.id };
}

const NOMBRES_M = ["Juan", "Carlos", "Diego", "Luis", "Andres", "Jose", "Pablo", "Daniel", "Sebastian", "Mateo", "Felipe", "Javier"];
const NOMBRES_F = ["Maria", "Ana", "Camila", "Sofia", "Valeria", "Paula", "Daniela", "Gabriela", "Lucia", "Martina", "Carolina", "Emilia"];
const APELLIDOS = ["Torres", "Gomez", "Vargas", "Lopez", "Perez", "Castro", "Ramirez", "Salazar", "Jimenez", "Pacheco", "Herrera", "Mora"];
const CARRERAS = [
  "Ingenieria Industrial",
  "Ingenieria de Sistemas",
  "Administracion de Empresas",
  "Derecho",
  "Psicologia",
  "Contabilidad y Auditoria",
  "Arquitectura",
];
const UNIS_ORIGEN = ["Universidad Central", "ESPE", "PUCE", "UCE", "UTE", "UDLA", "ESPOL"];

function rand<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }
function randInt(min: number, max: number) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function randFloat(min: number, max: number) { return Math.random() * (max - min) + min; }
function clamp(v: number, lo: number, hi: number) { return Math.max(lo, Math.min(hi, v)); }

/**
 * Genera una cedula ecuatoriana simulada valida (algoritmo modulo 10).
 */
function generarCedula(): string {
  const prov = String(randInt(1, 24)).padStart(2, "0");
  let sum = 0;
  const digits = [Number(prov[0]), Number(prov[1])];
  for (let i = 0; i < 7; i++) digits.push(randInt(0, 9));
  const coef = [2, 1, 2, 1, 2, 1, 2, 1, 2];
  for (let i = 0; i < 9; i++) {
    let d = digits[i] * coef[i];
    if (d >= 10) d -= 9;
    sum += d;
  }
  const verificador = (10 - (sum % 10)) % 10;
  digits.push(verificador);
  return digits.join("");
}

interface SimParticipant {
  participant_id: string;
  grupo: "A" | "B";
  nombres: string;
  cedula: string;
  correo: string;
  edad: number;
  carrera_actual: string;
  semestre: number;
  universidad_origen: string;
  ha_homologado_antes: boolean;
  consentimiento_firmado: boolean;
  autoriza_logs: boolean;
  canal_b: string | null;
  estado: "completado";
  registrado_at: string;
  intervencion_inicio_at: string;
  intervencion_fin_at: string;
  test_inicio_at: string;
  test_fin_at: string;
  tam_fin_at: string;
}

function buildParticipant(grupo: "A" | "B", index: number): SimParticipant {
  const id = `SIM-${grupo}${String(index).padStart(3, "0")}`;
  const isF = Math.random() > 0.5;
  const nom = `${rand(isF ? NOMBRES_F : NOMBRES_M)} ${rand(APELLIDOS)} ${rand(APELLIDOS)}`;
  const now = Date.now();
  const registrado = new Date(now - randInt(1, 30) * 86400000);
  const intervInicio = new Date(registrado.getTime() + randInt(5, 30) * 60000);
  // Grupo A: 18-22 min intervencion. Grupo B: 10-16 min (hipotesis investigacion).
  const durInterv = grupo === "A" ? randFloat(16, 22) : randFloat(9, 15);
  const intervFin = new Date(intervInicio.getTime() + durInterv * 60000);
  const testInicio = new Date(intervFin.getTime() + randInt(30, 180) * 1000);
  const testFin = new Date(testInicio.getTime() + randInt(10, 22) * 60000);
  const tamFin = new Date(testFin.getTime() + randInt(5, 12) * 60000);

  return {
    participant_id: id,
    grupo,
    nombres: nom,
    cedula: generarCedula(),
    correo: `${nom.toLowerCase().replace(/\s+/g, ".")}.sim@uti.edu.ec`,
    edad: randInt(18, 35),
    carrera_actual: rand(CARRERAS),
    semestre: randInt(1, 10),
    universidad_origen: rand(UNIS_ORIGEN),
    ha_homologado_antes: false,
    consentimiento_firmado: true,
    autoriza_logs: grupo === "B",
    canal_b: grupo === "B" ? rand(["web", "telegram", "avatar"]) : null,
    estado: "completado",
    registrado_at: registrado.toISOString(),
    intervencion_inicio_at: intervInicio.toISOString(),
    intervencion_fin_at: intervFin.toISOString(),
    test_inicio_at: testInicio.toISOString(),
    test_fin_at: testFin.toISOString(),
    tam_fin_at: tamFin.toISOString(),
  };
}

/**
 * Dado un item y la probabilidad de acierto, genera la respuesta cruda + puntaje.
 * Grupo B (chatbot) tiene una probabilidad ligeramente mayor (hipotesis H1).
 */
function buildResponse(item: TestItem, pAcierto: number, email: string) {
  const acierta = Math.random() < pAcierto;

  if (item.tipo === "MC") {
    const letras: Array<"a" | "b" | "c" | "d"> = ["a", "b", "c", "d"];
    const respuesta = acierta ? item.correcta : rand(letras.filter((l) => l !== item.correcta));
    return {
      respuesta,
      respuesta_parts: null,
      puntaje: acierta ? 5 : 0,
      corregido_auto: true,
      puntaje_eval_1: null,
      puntaje_eval_2: null,
      corregido_por_1: null,
      corregido_por_2: null,
      comentario_correccion: null,
    };
  }

  if (item.tipo === "ORDENAMIENTO") {
    const correcto = item.ordenCorrecto;
    if (acierta) {
      return {
        respuesta: correcto.join(","),
        respuesta_parts: correcto,
        puntaje: 5,
        corregido_auto: true,
        puntaje_eval_1: null, puntaje_eval_2: null,
        corregido_por_1: null, corregido_por_2: null, comentario_correccion: null,
      };
    }
    // perturbacion parcial: swap un par
    const shuffled = [...correcto];
    const i = randInt(0, shuffled.length - 2);
    [shuffled[i], shuffled[i + 1]] = [shuffled[i + 1], shuffled[i]];
    const correctos = shuffled.filter((v, idx) => v === correcto[idx]).length;
    const puntaje = Math.round((correctos / correcto.length) * 5 * 10) / 10;
    return {
      respuesta: shuffled.join(","),
      respuesta_parts: shuffled,
      puntaje,
      corregido_auto: true,
      puntaje_eval_1: null, puntaje_eval_2: null,
      corregido_por_1: null, corregido_por_2: null, comentario_correccion: null,
    };
  }

  // VF y SITUACIONAL — respuesta abierta + doble correccion
  let respuestaTxt: string;
  let puntajeBase: number;
  if (item.tipo === "VF") {
    const pickedVF = acierta ? item.correctaVF : item.correctaVF === "V" ? "F" : "V";
    respuestaTxt = `${pickedVF}. ${acierta ? "Es asi porque " + item.justificacionModelo.split(".")[0].toLowerCase() : "Creo que es asi por sentido comun"}.`;
    puntajeBase = acierta ? randFloat(4, 5) : randFloat(0, 2);
  } else {
    respuestaTxt = acierta
      ? `${item.respuestaModelo.slice(0, randInt(60, 140))}...`
      : "No estoy seguro, pero creo que tiene que ver con presentar documentos.";
    puntajeBase = acierta ? randFloat(3.5, 5) : randFloat(0, 2.5);
  }

  // Dos evaluadores con ligera discrepancia (simula acuerdo no perfecto)
  const p1 = clamp(Math.round(puntajeBase * 2) / 2, 0, 5);
  const delta = (Math.random() - 0.5) * 1.0;
  const p2 = clamp(Math.round((puntajeBase + delta) * 2) / 2, 0, 5);
  const finalScore = Math.round(((p1 + p2) / 2) * 10) / 10;

  return {
    respuesta: respuestaTxt,
    respuesta_parts: null,
    puntaje: finalScore,
    corregido_auto: false,
    puntaje_eval_1: p1,
    puntaje_eval_2: p2,
    corregido_por_1: email,
    corregido_por_2: "coevaluador.sim@uti.edu.ec",
    comentario_correccion: null,
  };
}

function buildTamScores(grupo: "A" | "B"): Record<string, number> {
  // Grupo B (chatbot) obtiene mejores scores TAM en promedio (hipotesis H4).
  const baseB = 4.2;
  const baseA = 3.4;
  const base = grupo === "B" ? baseB : baseA;
  const scale = () => clamp(Math.round(base + (Math.random() - 0.5) * 1.2), 1, 5);
  return {
    up1: scale(), up2: scale(), up3: scale(), up4: scale(), up5: scale(), up6: scale(),
    fup1: scale(), fup2: scale(), fup3: scale(), fup4: scale(), fup5: scale(),
    iuf1: scale(), iuf2: scale(), iuf3: scale(),
    sg1: scale(), sg2: scale(), sg3: scale(),
  };
}

const COMENTARIOS_B = [
  "El chatbot respondio rapido y de forma clara.",
  "Me gusto que pude preguntar en mis palabras y entender al toque.",
  "Hubiera querido que el chatbot me de los documentos exactos en un PDF.",
  "Buena experiencia, se siente mas dinamico que leer un PDF largo.",
  "Es util pero falta que me envie el link directo al formulario.",
];
const COMENTARIOS_A = [
  "El instructivo es largo, me costo encontrar lo que buscaba.",
  "La informacion esta, pero es poco amigable para leer.",
  "Prefiero un video o algo mas interactivo, el PDF se siente denso.",
  "Encontre la info pero tuve que leer varias paginas.",
  "Esta completo pero no se donde buscar primero.",
];

export async function POST(req: NextRequest) {
  const authRes = await verifyAdmin(req);
  if (authRes instanceof NextResponse) return authRes;
  const { email } = authRes;

  const body = await req.json().catch(() => ({}));
  const nA = Math.min(Math.max(Number(body.n_a ?? 15), 0), 100);
  const nB = Math.min(Math.max(Number(body.n_b ?? 15), 0), 100);

  // Encontrar proximo indice disponible para SIM-A y SIM-B
  const { data: existing } = await supabase
    .from("evaluation_participants")
    .select("participant_id")
    .like("participant_id", "SIM-%");
  const existingIds = new Set((existing ?? []).map((r) => r.participant_id as string));

  const participants: SimParticipant[] = [];
  const testRows: Array<Record<string, unknown>> = [];
  const resultRows: Array<Record<string, unknown>> = [];

  const add = (grupo: "A" | "B", count: number) => {
    let nextIdx = 1;
    for (let k = 0; k < count; k++) {
      while (existingIds.has(`SIM-${grupo}${String(nextIdx).padStart(3, "0")}`)) nextIdx++;
      const p = buildParticipant(grupo, nextIdx);
      existingIds.add(p.participant_id);
      nextIdx++;
      participants.push(p);

      // Respuestas: B ~72%, A ~58% de probabilidad media de acierto
      const pAcierto = grupo === "B" ? randFloat(0.65, 0.85) : randFloat(0.45, 0.7);
      let totalScore = 0;
      for (const item of TEST_ITEMS) {
        const r = buildResponse(item, pAcierto, email);
        totalScore += Number(r.puntaje);
        testRows.push({
          participant_id: p.participant_id,
          item_number: item.number,
          dimension: item.dimension,
          tipo: item.tipo,
          ...r,
        });
      }
      const tam = buildTamScores(grupo);
      const precision = (testRows.filter((t) => t.participant_id === p.participant_id && t.puntaje === 5).length / TEST_ITEMS.length) * 100;
      const durMin = (new Date(p.intervencion_fin_at).getTime() - new Date(p.intervencion_inicio_at).getTime()) / 60000;
      resultRows.push({
        participant_id: p.participant_id,
        grupo,
        test_score: Math.round(totalScore * 10) / 10,
        test_precision: Math.round(precision * 10) / 10,
        time_minutes: Math.round(durMin * 10) / 10,
        num_consultas: grupo === "B" ? randInt(5, 14) : randInt(6, 18),
        tarea_completada: totalScore >= 60,
        ...tam,
        open_response: rand(grupo === "B" ? COMENTARIOS_B : COMENTARIOS_A),
      });
    }
  };

  add("A", nA);
  add("B", nB);

  // Insertar en batches
  const { error: pErr } = await supabase.from("evaluation_participants").insert(participants);
  if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 });

  const { error: tErr } = await supabase.from("evaluation_test_responses").insert(testRows);
  if (tErr) return NextResponse.json({ error: tErr.message }, { status: 500 });

  const { error: rErr } = await supabase.from("evaluation_results").upsert(resultRows, { onConflict: "participant_id" });
  if (rErr) return NextResponse.json({ error: rErr.message }, { status: 500 });

  return NextResponse.json({
    ok: true,
    creados: { grupo_a: nA, grupo_b: nB, total: nA + nB },
    test_rows: testRows.length,
    result_rows: resultRows.length,
  });
}

/**
 * DELETE limpia todos los participantes simulados (prefijo SIM-).
 * Las FK con ON DELETE CASCADE borran respuestas y results automaticamente.
 */
export async function DELETE(req: NextRequest) {
  const authRes = await verifyAdmin(req);
  if (authRes instanceof NextResponse) return authRes;

  const { error, count } = await supabase
    .from("evaluation_participants")
    .delete({ count: "exact" })
    .like("participant_id", "SIM-%");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, eliminados: count ?? 0 });
}
