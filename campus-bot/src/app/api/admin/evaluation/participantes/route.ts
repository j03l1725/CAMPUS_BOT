import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { TEST_ITEMS } from "@/lib/evaluacion-items";

/**
 * GET /api/admin/evaluacion/participantes?grupo=A|B&estado=...&carrera=...&q=...
 * Lista participantes con su progreso (respuestas dadas, items manuales pendientes)
 * y el score actual agregado desde evaluation_results.
 */
async function verifyAdmin(req: NextRequest): Promise<NextResponse | null> {
  const token =
    req.headers.get("authorization")?.replace("Bearer ", "") ||
    new URL(req.url).searchParams.get("token");
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  return null;
}

const ITEMS_MANUALES = TEST_ITEMS.filter((i) => !i.autoCorregible).map((i) => i.number);
const TOTAL_ITEMS = TEST_ITEMS.length;

export async function GET(req: NextRequest) {
  const authErr = await verifyAdmin(req);
  if (authErr) return authErr;

  const url = new URL(req.url);
  const grupo = url.searchParams.get("grupo");
  const estado = url.searchParams.get("estado");
  const carrera = url.searchParams.get("carrera");
  const q = url.searchParams.get("q");

  let query = supabase
    .from("evaluation_participants")
    .select("*")
    .order("participant_id", { ascending: true });

  if (grupo && grupo !== "all") query = query.eq("grupo", grupo);
  if (estado && estado !== "all") query = query.eq("estado", estado);
  if (carrera && carrera !== "all") query = query.eq("carrera_actual", carrera);
  if (q) {
    query = query.or(
      `participant_id.ilike.%${q}%,nombres.ilike.%${q}%,correo.ilike.%${q}%,cedula.ilike.%${q}%`
    );
  }

  const { data: participants, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const ids = (participants ?? []).map((p) => p.participant_id);
  if (ids.length === 0) return NextResponse.json({ participants: [] });

  const [{ data: responses }, { data: results }] = await Promise.all([
    supabase
      .from("evaluation_test_responses")
      .select("participant_id, item_number, puntaje, puntaje_eval_1, puntaje_eval_2, corregido_auto")
      .in("participant_id", ids),
    supabase
      .from("evaluation_results")
      .select("*")
      .in("participant_id", ids),
  ]);

  const respByPart = new Map<string, typeof responses>();
  for (const r of responses ?? []) {
    const arr = respByPart.get(r.participant_id) ?? [];
    arr.push(r);
    respByPart.set(r.participant_id, arr);
  }
  const resByPart = new Map((results ?? []).map((r) => [r.participant_id, r]));

  const enriched = (participants ?? []).map((p) => {
    const resp = respByPart.get(p.participant_id) ?? [];
    const respondidos = resp.length;
    const pendientesManual = ITEMS_MANUALES.filter(
      (n) => !resp.some((r) => r.item_number === n && r.puntaje != null)
    ).length;
    const totalItemsCorregidos = resp.filter((r) => r.puntaje != null).length;
    const result = resByPart.get(p.participant_id) ?? null;
    return {
      ...p,
      respuestas_dadas: respondidos,
      respuestas_total: TOTAL_ITEMS,
      items_manuales_pendientes: pendientesManual,
      items_corregidos: totalItemsCorregidos,
      test_score: result?.test_score ?? null,
      tam_completo: result
        ? [
            result.up1, result.up2, result.up3, result.up4, result.up5, result.up6,
            result.fup1, result.fup2, result.fup3, result.fup4, result.fup5,
            result.iuf1, result.iuf2, result.iuf3,
            result.sg1, result.sg2, result.sg3,
          ].every((v) => v != null)
        : false,
    };
  });

  return NextResponse.json({ participants: enriched });
}

export async function DELETE(req: NextRequest) {
  const authErr = await verifyAdmin(req);
  if (authErr) return authErr;
  const { participant_id } = await req.json();
  if (!participant_id) return NextResponse.json({ error: "participant_id required" }, { status: 400 });
  const { error } = await supabase
    .from("evaluation_participants")
    .delete()
    .eq("participant_id", participant_id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
