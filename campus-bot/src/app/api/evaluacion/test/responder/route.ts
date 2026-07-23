import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { supabase } from "@/lib/supabase";
import { verifyParticipantToken, PARTICIPANT_COOKIE } from "@/lib/evaluacion-token";
import { TEST_ITEMS } from "@/lib/evaluacion-items";

interface Body {
  item_number: number;
  respuesta?: string;
  respuesta_parts?: unknown;
}

function autoGrade(item: (typeof TEST_ITEMS)[number], body: Body): number | null {
  if (!item.autoCorregible) return null;
  if (item.tipo === "MC") {
    return body.respuesta && body.respuesta === item.correcta ? 5 : 0;
  }
  if (item.tipo === "ORDENAMIENTO") {
    const parts = body.respuesta_parts;
    if (!Array.isArray(parts) || parts.length !== item.ordenCorrecto.length) return 0;
    const isCorrect = parts.every((p, i) => Number(p) === item.ordenCorrecto[i]);
    return isCorrect ? 5 : 0;
  }
  return null;
}

export async function POST(req: NextRequest) {
  const cookieStore = await cookies();
  const token = cookieStore.get(PARTICIPANT_COOKIE)?.value;
  const verified = await verifyParticipantToken(token);
  if (!verified) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const body = (await req.json()) as Body;
  if (!body.item_number || body.item_number < 1 || body.item_number > 20) {
    return NextResponse.json({ error: "item_number invalido" }, { status: 400 });
  }
  const item = TEST_ITEMS.find((i) => i.number === body.item_number);
  if (!item) {
    return NextResponse.json({ error: "Item no existe" }, { status: 404 });
  }

  const puntaje = autoGrade(item, body);

  const row = {
    participant_id: verified.participantId,
    item_number: body.item_number,
    dimension: item.dimension,
    tipo: item.tipo,
    respuesta: body.respuesta ?? null,
    respuesta_parts: body.respuesta_parts ?? null,
    puntaje,
    corregido_auto: puntaje !== null,
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase
    .from("evaluation_test_responses")
    .upsert(row, { onConflict: "participant_id,item_number" });

  if (error) {
    console.error("test/responder error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
