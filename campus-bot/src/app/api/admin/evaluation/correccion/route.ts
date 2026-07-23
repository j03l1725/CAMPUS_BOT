import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { TEST_ITEMS } from "@/lib/evaluacion-items";

async function verifyAdmin(req: NextRequest): Promise<{ email: string } | NextResponse> {
  const token = req.headers.get("authorization")?.replace("Bearer ", "");
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  return { email: data.user.email ?? data.user.id };
}

/**
 * POST /api/admin/evaluacion/correccion
 * Body: { participant_id, item_number, puntaje_eval_1?, puntaje_eval_2?, comentario? }
 *
 * Guarda los puntajes de evaluador 1 y 2. El puntaje final es el promedio si
 * ambos existen, o el único disponible. Se registra al evaluador actual en el
 * campo correcto según quién corrige primero.
 */
export async function POST(req: NextRequest) {
  const authRes = await verifyAdmin(req);
  if (authRes instanceof NextResponse) return authRes;
  const { email } = authRes;

  const body = await req.json();
  const { participant_id, item_number, puntaje_eval_1, puntaje_eval_2, comentario } = body;

  if (!participant_id || typeof item_number !== "number") {
    return NextResponse.json({ error: "participant_id e item_number requeridos" }, { status: 400 });
  }

  const item = TEST_ITEMS.find((i) => i.number === item_number);
  if (!item) return NextResponse.json({ error: "Item no existe" }, { status: 404 });
  if (item.autoCorregible) {
    return NextResponse.json({ error: "Item auto-corregido, no requiere correccion manual" }, { status: 400 });
  }

  const updates: Record<string, unknown> = {
    corregido_auto: false,
    comentario_correccion: comentario ?? null,
    updated_at: new Date().toISOString(),
  };

  if (puntaje_eval_1 !== undefined && puntaje_eval_1 !== null) {
    updates.puntaje_eval_1 = puntaje_eval_1;
    updates.corregido_por_1 = email;
  }
  if (puntaje_eval_2 !== undefined && puntaje_eval_2 !== null) {
    updates.puntaje_eval_2 = puntaje_eval_2;
    updates.corregido_por_2 = email;
  }

  const e1 = puntaje_eval_1 ?? null;
  const e2 = puntaje_eval_2 ?? null;
  if (e1 != null && e2 != null) {
    updates.puntaje = (Number(e1) + Number(e2)) / 2;
  } else if (e1 != null) {
    updates.puntaje = Number(e1);
  } else if (e2 != null) {
    updates.puntaje = Number(e2);
  }

  const { data: existing } = await supabase
    .from("evaluation_test_responses")
    .select("id, puntaje_eval_1, puntaje_eval_2, corregido_por_1, corregido_por_2")
    .eq("participant_id", participant_id)
    .eq("item_number", item_number)
    .maybeSingle();

  let result;
  if (existing) {
    const prev1 = existing.puntaje_eval_1;
    const prev2 = existing.puntaje_eval_2;
    const final1 = updates.puntaje_eval_1 ?? prev1;
    const final2 = updates.puntaje_eval_2 ?? prev2;
    if (final1 != null && final2 != null) updates.puntaje = (Number(final1) + Number(final2)) / 2;
    else if (final1 != null) updates.puntaje = Number(final1);
    else if (final2 != null) updates.puntaje = Number(final2);

    const { data, error } = await supabase
      .from("evaluation_test_responses")
      .update(updates)
      .eq("id", existing.id)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    result = data;
  } else {
    const { data, error } = await supabase
      .from("evaluation_test_responses")
      .insert({
        participant_id,
        item_number,
        dimension: item.dimension,
        tipo: item.tipo,
        ...updates,
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    result = data;
  }

  await recomputeTestScore(participant_id);
  return NextResponse.json({ ok: true, response: result });
}

async function recomputeTestScore(participantId: string) {
  const { data: resps } = await supabase
    .from("evaluation_test_responses")
    .select("puntaje")
    .eq("participant_id", participantId);
  if (!resps) return;
  const total = resps.reduce((s, r) => s + (r.puntaje != null ? Number(r.puntaje) : 0), 0);
  const precisionCount = resps.filter((r) => Number(r.puntaje) === 5).length;
  const pct = resps.length > 0 ? (precisionCount / TEST_ITEMS.length) * 100 : 0;

  const { data: participant } = await supabase
    .from("evaluation_participants")
    .select("grupo")
    .eq("participant_id", participantId)
    .maybeSingle();

  await supabase.from("evaluation_results").upsert(
    {
      participant_id: participantId,
      grupo: participant?.grupo ?? "A",
      test_score: total,
      test_precision: pct,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "participant_id" }
  );
}
