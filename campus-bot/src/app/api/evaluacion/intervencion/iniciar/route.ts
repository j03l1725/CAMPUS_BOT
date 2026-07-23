import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { supabase } from "@/lib/supabase";
import { verifyParticipantToken, PARTICIPANT_COOKIE } from "@/lib/evaluacion-token";

export async function POST() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PARTICIPANT_COOKIE)?.value;
  const verified = await verifyParticipantToken(token);
  if (!verified) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const { data: existing } = await supabase
    .from("evaluation_participants")
    .select("estado, intervencion_inicio_at")
    .eq("participant_id", verified.participantId)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Participante no encontrado" }, { status: 404 });
  }

  // Idempotente: si ya inicio, no sobreescribir el timestamp
  if (existing.intervencion_inicio_at) {
    return NextResponse.json({
      ok: true,
      already_started: true,
      intervencion_inicio_at: existing.intervencion_inicio_at,
    });
  }

  const now = new Date().toISOString();
  const { error } = await supabase
    .from("evaluation_participants")
    .update({ estado: "intervencion", intervencion_inicio_at: now })
    .eq("participant_id", verified.participantId);

  if (error) {
    console.error("intervencion/iniciar error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, intervencion_inicio_at: now });
}
