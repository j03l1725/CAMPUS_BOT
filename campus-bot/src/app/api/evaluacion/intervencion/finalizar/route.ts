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

  const now = new Date().toISOString();
  const { error } = await supabase
    .from("evaluation_participants")
    .update({ estado: "test", intervencion_fin_at: now })
    .eq("participant_id", verified.participantId);

  if (error) {
    console.error("intervencion/finalizar error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, intervencion_fin_at: now, next: "/evaluacion/test" });
}
