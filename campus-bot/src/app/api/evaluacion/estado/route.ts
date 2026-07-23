import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { supabase } from "@/lib/supabase";
import { verifyParticipantToken, PARTICIPANT_COOKIE } from "@/lib/evaluacion-token";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PARTICIPANT_COOKIE)?.value;
  const verified = await verifyParticipantToken(token);
  if (!verified) {
    return NextResponse.json({ authenticated: false }, { status: 200 });
  }

  const { data, error } = await supabase
    .from("evaluation_participants")
    .select("participant_id, grupo, estado, carrera_actual, semestre, canal_b")
    .eq("participant_id", verified.participantId)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ authenticated: false }, { status: 200 });
  }

  return NextResponse.json({
    authenticated: true,
    participant_id: data.participant_id,
    grupo: data.grupo,
    estado: data.estado,
    carrera_actual: data.carrera_actual,
    semestre: data.semestre,
    canal_b: data.canal_b,
  });
}
