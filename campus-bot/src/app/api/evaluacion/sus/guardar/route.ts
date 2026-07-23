import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { supabase } from "@/lib/supabase";
import { verifyParticipantToken, PARTICIPANT_COOKIE } from "@/lib/evaluacion-token";
import { SUS_ITEMS, puntajeSUS } from "@/lib/sus-items";

interface Body {
  respuestas: Record<number, number>; // numeroItem (1-10) -> valor 1-5
}

export async function POST(req: NextRequest) {
  const cookieStore = await cookies();
  const token = cookieStore.get(PARTICIPANT_COOKIE)?.value;
  const verified = await verifyParticipantToken(token);
  if (!verified) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const body = (await req.json()) as Body;
  if (!body.respuestas || typeof body.respuestas !== "object") {
    return NextResponse.json({ error: "respuestas requeridas" }, { status: 400 });
  }

  for (const it of SUS_ITEMS) {
    const v = body.respuestas[it.numero];
    if (typeof v !== "number" || v < 1 || v > 5) {
      return NextResponse.json(
        { error: `Item SUS ${it.numero} invalido (1-5)` },
        { status: 400 },
      );
    }
  }

  const puntaje = puntajeSUS(body.respuestas);
  if (puntaje === null) {
    return NextResponse.json({ error: "Respuestas SUS incompletas" }, { status: 400 });
  }

  const susRow: Record<string, number | string> = {
    participant_id: verified.participantId,
    puntaje,
  };
  for (const it of SUS_ITEMS) susRow[`s${it.numero}`] = body.respuestas[it.numero];

  const { error: susErr } = await supabase
    .from("evaluation_sus")
    .upsert(susRow, { onConflict: "participant_id" });
  if (susErr) {
    console.error("sus/guardar error:", susErr);
    return NextResponse.json({ error: susErr.message }, { status: 500 });
  }

  await supabase
    .from("evaluation_results")
    .update({ sus_score: puntaje, updated_at: new Date().toISOString() })
    .eq("participant_id", verified.participantId);

  await supabase
    .from("evaluation_participants")
    .update({ estado: "tam" })
    .eq("participant_id", verified.participantId);

  return NextResponse.json({ ok: true, puntaje, next: "/evaluacion/tam" });
}
