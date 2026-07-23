import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
  computeInforme,
  type TaskRow,
  type SusRow,
  type ResultRow,
} from "@/lib/eval-analysis";

async function verifyAdmin(req: NextRequest): Promise<NextResponse | null> {
  const token =
    req.headers.get("authorization")?.replace("Bearer ", "") ||
    new URL(req.url).searchParams.get("token");
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  return null;
}

/**
 * GET /api/admin/evaluation/informe?token=...
 * Devuelve:
 *  - informe: agregados (descriptiva + comparación pareada) sobre los participantes completados.
 *  - detalle: por participante (datos crudos) para la corrección de aciertos.
 */
export async function GET(req: NextRequest) {
  const authErr = await verifyAdmin(req);
  if (authErr) return authErr;

  const [{ data: parts }, { data: tasks }, { data: sus }, { data: results }] = await Promise.all([
    supabase
      .from("evaluation_participants")
      .select("participant_id, nombres, estado, orden_contrabalance, carrera_actual, semestre, correo, created_at, tam_fin_at"),
    supabase.from("evaluation_tasks").select("participant_id, tarea_id, canal, tiempo_seg, respuesta, acierto"),
    supabase.from("evaluation_sus").select("participant_id, puntaje"),
    supabase.from("evaluation_results").select("*"),
  ]);

  const partsArr = (parts ?? []) as Array<{ participant_id: string; estado?: string }>;
  const completados = partsArr
    .filter((p) => p.estado === "completado")
    .map((p) => p.participant_id);

  // El informe agregado usa SOLO a los participantes completados (los que están
  // en curso o cancelados no deben contaminar tiempos/SUS/TAM). El detalle de abajo
  // sí devuelve todo, para la gestión y la corrección.
  const completadosSet = new Set(completados);
  const soloCompletados = <T extends { participant_id: string }>(rows: T[] | null) =>
    (rows ?? []).filter((r) => completadosSet.has(r.participant_id));

  const informe = computeInforme(
    completados,
    soloCompletados(tasks as Array<{ participant_id: string }> | null) as unknown as TaskRow[],
    soloCompletados(sus as Array<{ participant_id: string }> | null) as unknown as SusRow[],
    soloCompletados(results as Array<{ participant_id: string }> | null) as unknown as ResultRow[],
  );

  return NextResponse.json({
    ok: true,
    informe,
    detalle: {
      participants: parts ?? [],
      tasks: tasks ?? [],
      sus: sus ?? [],
      results: results ?? [],
    },
  });
}
