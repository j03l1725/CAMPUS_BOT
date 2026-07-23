import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { supabase } from "@/lib/supabase";
import { verifyParticipantToken, PARTICIPANT_COOKIE } from "@/lib/evaluacion-token";
import { TAM_ITEMS, PREF_ITEMS, PREF_OPCIONES } from "@/lib/tam-items";

interface Body {
  respuestas: Record<string, number>; // codigo TAM -> 1-5
  preferencias?: Record<string, string>; // pref_* -> pdf|campusbot|igual
  open_response?: string;
}

const PREF_VALIDOS = PREF_OPCIONES.map((o) => o.valor);

export async function POST(req: NextRequest) {
  const cookieStore = await cookies();
  const token = cookieStore.get(PARTICIPANT_COOKIE)?.value;
  const verified = await verifyParticipantToken(token);
  if (!verified) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const body = (await req.json()) as Body;
  if (!body.respuestas || typeof body.respuestas !== "object") {
    return NextResponse.json({ error: "respuestas requeridas" }, { status: 400 });
  }

  const update: Record<string, number | string | null> = {};
  for (const item of TAM_ITEMS) {
    const v = body.respuestas[item.codigo];
    if (typeof v !== "number" || v < 1 || v > 5) {
      return NextResponse.json(
        { error: `Item ${item.codigo} invalido (debe ser numero 1-5)` },
        { status: 400 },
      );
    }
    update[item.codigo.toLowerCase()] = v;
  }

  // Preferencias (opcionales pero validadas si vienen).
  const prefs = body.preferencias ?? {};
  for (const pref of PREF_ITEMS) {
    const val = prefs[pref.codigo];
    if (val === undefined || val === null || val === "") {
      update[pref.codigo] = null;
      continue;
    }
    if (!PREF_VALIDOS.includes(val as (typeof PREF_VALIDOS)[number])) {
      return NextResponse.json(
        { error: `Preferencia ${pref.codigo} invalida` },
        { status: 400 },
      );
    }
    update[pref.codigo] = val;
  }

  update.open_response = body.open_response ?? null;
  update.updated_at = new Date().toISOString();

  const { error: upErr } = await supabase
    .from("evaluation_results")
    .update(update)
    .eq("participant_id", verified.participantId);

  if (upErr) {
    console.error("tam/guardar error:", upErr);
    return NextResponse.json({ error: upErr.message }, { status: 500 });
  }

  const now = new Date().toISOString();
  await supabase
    .from("evaluation_participants")
    .update({ estado: "completado", tam_fin_at: now })
    .eq("participant_id", verified.participantId);

  return NextResponse.json({ ok: true, next: "/evaluacion/completado" });
}
