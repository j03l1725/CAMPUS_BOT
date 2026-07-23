import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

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
 * GET /api/admin/evaluacion/participantes/[participant_id]
 * Devuelve participante + sus 20 respuestas + result + notas del facilitador.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ participant_id: string }> }
) {
  const authErr = await verifyAdmin(req);
  if (authErr) return authErr;

  const { participant_id } = await context.params;
  if (!participant_id) {
    return NextResponse.json({ error: "participant_id required" }, { status: 400 });
  }

  const [{ data: participant, error: pErr }, { data: responses, error: rErr }, { data: result }, { data: notes }] =
    await Promise.all([
      supabase.from("evaluation_participants").select("*").eq("participant_id", participant_id).maybeSingle(),
      supabase
        .from("evaluation_test_responses")
        .select("*")
        .eq("participant_id", participant_id)
        .order("item_number", { ascending: true }),
      supabase.from("evaluation_results").select("*").eq("participant_id", participant_id).maybeSingle(),
      supabase.from("evaluation_facilitator_notes").select("*").eq("participant_id", participant_id),
    ]);

  if (pErr) return NextResponse.json({ error: pErr.message }, { status: 500 });
  if (rErr) return NextResponse.json({ error: rErr.message }, { status: 500 });
  if (!participant) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  return NextResponse.json({
    participant,
    responses: responses ?? [],
    result: result ?? null,
    notes: notes ?? [],
  });
}

/**
 * PATCH /api/admin/evaluation/participantes/[participant_id]
 * Body: { action: "cancelar" | "reactivar" }
 *  - cancelar:  marca la evaluación como 'abandonado' (Cancelada). No borra datos.
 *  - reactivar: la devuelve al estado del flujo según su progreso real (tareas/sus/tam/completado).
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ participant_id: string }> }
) {
  const authErr = await verifyAdmin(req);
  if (authErr) return authErr;

  const { participant_id } = await context.params;
  if (!participant_id) {
    return NextResponse.json({ error: "participant_id required" }, { status: 400 });
  }

  const { action } = (await req.json()) as { action?: string };

  let estado: string;
  if (action === "cancelar") {
    estado = "abandonado";
  } else if (action === "reactivar") {
    // Restaura al estado del flujo según hasta dónde llegó el participante.
    const [{ count: nTasks }, { count: nSus }, { data: result }] = await Promise.all([
      supabase
        .from("evaluation_tasks")
        .select("id", { count: "exact" })
        .eq("participant_id", participant_id),
      supabase
        .from("evaluation_sus")
        .select("id", { count: "exact" })
        .eq("participant_id", participant_id),
      supabase
        .from("evaluation_results")
        .select("pref_rapidez, pref_seguridad, pref_futuro")
        .eq("participant_id", participant_id)
        .maybeSingle(),
    ]);
    const tamHecho = !!result && (result.pref_rapidez != null || result.pref_seguridad != null || result.pref_futuro != null);
    if (tamHecho) estado = "completado";
    else if ((nSus ?? 0) > 0) estado = "tam";
    else if ((nTasks ?? 0) >= 4) estado = "sus";
    else estado = "tareas";
  } else {
    return NextResponse.json({ error: "action inválida (cancelar|reactivar)" }, { status: 400 });
  }

  const { error } = await supabase
    .from("evaluation_participants")
    .update({ estado })
    .eq("participant_id", participant_id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true, participant_id, estado });
}
