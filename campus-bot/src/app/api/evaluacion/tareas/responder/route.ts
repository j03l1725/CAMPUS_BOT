import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { supabase } from "@/lib/supabase";
import { verifyParticipantToken, PARTICIPANT_COOKIE } from "@/lib/evaluacion-token";
import {
  TAREAS,
  TAREAS_TOTAL,
  canalDeTarea,
  calificarTarea,
  type OrdenContrabalance,
  type TareaEval,
} from "@/lib/eval-tareas";

interface Body {
  tarea_id: TareaEval["id"];
  tiempo_seg: number;
  respuesta: string;
}

const IDS = TAREAS.map((t) => t.id);

export async function POST(req: NextRequest) {
  const cookieStore = await cookies();
  const token = cookieStore.get(PARTICIPANT_COOKIE)?.value;
  const verified = await verifyParticipantToken(token);
  if (!verified) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const body = (await req.json()) as Body;
  if (!IDS.includes(body.tarea_id)) {
    return NextResponse.json({ error: "tarea_id invalido" }, { status: 400 });
  }
  if (typeof body.tiempo_seg !== "number" || body.tiempo_seg < 0) {
    return NextResponse.json({ error: "tiempo_seg invalido" }, { status: 400 });
  }

  const { data: p } = await supabase
    .from("evaluation_participants")
    .select("orden_contrabalance, estado")
    .eq("participant_id", verified.participantId)
    .maybeSingle();
  if (!p) return NextResponse.json({ error: "Participante no encontrado" }, { status: 404 });

  const orden = (p.orden_contrabalance ?? "O1") as OrdenContrabalance;
  const canal = canalDeTarea(orden, body.tarea_id);
  const respuesta = (body.respuesta ?? "").trim();
  const acierto = calificarTarea(body.tarea_id, respuesta); // sugerencia automática (el panel permite ajustar)

  const { error: upErr } = await supabase
    .from("evaluation_tasks")
    .upsert(
      {
        participant_id: verified.participantId,
        tarea_id: body.tarea_id,
        canal,
        tiempo_seg: Math.round(body.tiempo_seg * 100) / 100,
        respuesta: respuesta || null,
        acierto,
        corregido_por: "auto",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "participant_id,tarea_id" },
    );
  if (upErr) {
    console.error("tareas/responder upsert error:", upErr);
    return NextResponse.json({ error: upErr.message }, { status: 500 });
  }

  // ¿Completó las 4 tareas?
  const { count } = await supabase
    .from("evaluation_tasks")
    .select("tarea_id", { count: "exact" })
    .eq("participant_id", verified.participantId);

  const completo = (count ?? 0) >= TAREAS_TOTAL;
  if (completo) {
    await supabase
      .from("evaluation_participants")
      .update({ estado: "sus" })
      .eq("participant_id", verified.participantId);
  }

  return NextResponse.json({
    ok: true,
    completo,
    next: completo ? "/evaluacion/sus" : null,
  });
}
