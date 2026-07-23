import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { supabase } from "@/lib/supabase";
import { verifyParticipantToken, PARTICIPANT_COOKIE } from "@/lib/evaluacion-token";
import { TEST_ITEMS } from "@/lib/evaluacion-items";

/**
 * Finaliza el test:
 *  - Calcula el puntaje provisional (suma de items auto-corregidos).
 *  - Marca el participante en estado "tam".
 *  - Devuelve el desglose para informar al usuario.
 *
 * Los items con correccion manual quedan con puntaje NULL hasta que un evaluador
 * los corrija desde el panel admin (CorreccionManual.tsx — Sprint 4).
 */
export async function POST() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PARTICIPANT_COOKIE)?.value;
  const verified = await verifyParticipantToken(token);
  if (!verified) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const { data: respuestas, error: rErr } = await supabase
    .from("evaluation_test_responses")
    .select("item_number, puntaje, corregido_auto")
    .eq("participant_id", verified.participantId);

  if (rErr) {
    return NextResponse.json({ error: rErr.message }, { status: 500 });
  }

  const respuestasArr = respuestas ?? [];
  const autoScore = respuestasArr
    .filter((r) => r.corregido_auto && r.puntaje !== null)
    .reduce((sum, r) => sum + Number(r.puntaje), 0);

  const itemsAutoTotal = TEST_ITEMS.filter((i) => i.autoCorregible).length;
  const itemsManualTotal = TEST_ITEMS.length - itemsAutoTotal;
  const respondidos = respuestasArr.length;
  const tareaCompletada = respondidos >= Math.ceil(TEST_ITEMS.length * 0.6);

  const now = new Date().toISOString();
  const { error: updErr } = await supabase
    .from("evaluation_participants")
    .update({ estado: "tam", test_fin_at: now })
    .eq("participant_id", verified.participantId);

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 500 });
  }

  // Crear/actualizar fila preliminar en evaluation_results con el puntaje auto.
  // El puntaje final se completara cuando se corrijan los items manuales.
  const { data: participante } = await supabase
    .from("evaluation_participants")
    .select("grupo, intervencion_inicio_at, intervencion_fin_at")
    .eq("participant_id", verified.participantId)
    .maybeSingle();

  const intervencionMin =
    participante?.intervencion_inicio_at && participante?.intervencion_fin_at
      ? (new Date(participante.intervencion_fin_at).getTime() -
          new Date(participante.intervencion_inicio_at).getTime()) /
        60000
      : null;

  await supabase.from("evaluation_results").upsert(
    {
      participant_id: verified.participantId,
      grupo: participante?.grupo ?? "A",
      test_score: autoScore,
      time_minutes: intervencionMin,
      tarea_completada: tareaCompletada,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "participant_id" }
  );

  return NextResponse.json({
    ok: true,
    auto_score: autoScore,
    items_auto: itemsAutoTotal,
    items_manuales_pendientes: itemsManualTotal,
    items_respondidos: respondidos,
    next: "/evaluacion/tam",
  });
}
