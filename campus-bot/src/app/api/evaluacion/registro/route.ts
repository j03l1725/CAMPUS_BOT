import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { supabase } from "@/lib/supabase";
import {
  signParticipantToken,
  PARTICIPANT_COOKIE,
  PARTICIPANT_COOKIE_MAX_AGE,
} from "@/lib/evaluacion-token";
import { ordenPorContador } from "@/lib/eval-tareas";

interface RegistroBody {
  nombres: string;
  cedula: string;
  correo: string;
  edad: number;
  carrera_actual: string;
  semestre: number;
  universidad_origen?: string;
  ha_homologado_antes: boolean;
  consentimiento_firmado: boolean;
  autoriza_logs: boolean;
}

function bad(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

/**
 * ID global de participante (P-01, P-02, …) y orden contrabalanceado por contador.
 * Diseño intra-sujeto: ya no hay grupos A/B.
 */
async function nextParticipant(): Promise<{ id: string; orden: "O1" | "O2" }> {
  const { data, error } = await supabase
    .from("evaluation_participants")
    .select("participant_id");
  if (error) throw error;
  // Usar (máximo número existente)+1, NO el conteo: así, si se borró un
  // participante intermedio, el nuevo ID no colisiona con uno ya existente.
  let max = 0;
  for (const row of (data ?? []) as Array<{ participant_id: string }>) {
    const m = /^P-(\d+)$/.exec(row.participant_id);
    if (m) {
      const v = parseInt(m[1], 10);
      if (v > max) max = v;
    }
  }
  const n = max + 1;
  return { id: `P-${String(n).padStart(2, "0")}`, orden: ordenPorContador(n) };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as RegistroBody;

    const required: Array<keyof RegistroBody> = [
      "nombres",
      "cedula",
      "correo",
      "edad",
      "carrera_actual",
      "semestre",
      "ha_homologado_antes",
      "consentimiento_firmado",
      "autoriza_logs",
    ];
    for (const k of required) {
      if (body[k] === undefined || body[k] === null || body[k] === "") {
        return bad(400, `Campo requerido faltante: ${k}`);
      }
    }
    if (!body.consentimiento_firmado) {
      return bad(400, "Debe firmar el consentimiento informado para participar.");
    }
    if (body.ha_homologado_antes) {
      return bad(409, "No cumple el criterio de inclusion: ha homologado antes.");
    }
    if (!/^\d{10}$/.test(body.cedula)) {
      return bad(400, "Cedula invalida (10 digitos).");
    }
    if (body.edad < 16 || body.edad > 80) return bad(400, "Edad fuera de rango.");
    if (body.semestre < 1 || body.semestre > 12) return bad(400, "Semestre fuera de rango.");

    const { data: existing } = await supabase
      .from("evaluation_participants")
      .select("participant_id")
      .eq("cedula", body.cedula)
      .maybeSingle();
    if (existing) {
      return bad(409, "Esta cedula ya esta registrada en el estudio.");
    }

    const { id: participantId, orden } = await nextParticipant();

    const { error: insertError } = await supabase.from("evaluation_participants").insert({
      participant_id: participantId,
      grupo: null,
      orden_contrabalance: orden,
      nombres: body.nombres.trim(),
      cedula: body.cedula,
      correo: body.correo.trim().toLowerCase(),
      edad: body.edad,
      carrera_actual: body.carrera_actual,
      semestre: body.semestre,
      universidad_origen: body.universidad_origen ?? "UTI",
      ha_homologado_antes: false,
      consentimiento_firmado: true,
      autoriza_logs: !!body.autoriza_logs,
      estado: "tareas",
    });

    if (insertError) {
      console.error("evaluation_participants insert error:", insertError);
      return bad(500, insertError.message);
    }

    // Fila de resultados (se completa en SUS/TAM más adelante).
    const { error: resErr } = await supabase
      .from("evaluation_results")
      .insert({ participant_id: participantId });
    if (resErr) {
      console.error("evaluation_results insert error:", resErr);
      // no es bloqueante: SUS/TAM hacen update; queda en logs.
    }

    const token = await signParticipantToken(participantId);
    const cookieStore = await cookies();
    cookieStore.set(PARTICIPANT_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: PARTICIPANT_COOKIE_MAX_AGE,
    });

    return NextResponse.json({
      ok: true,
      participant_id: participantId,
      next: "/evaluacion/tareas",
    });
  } catch (err) {
    console.error("Registro evaluacion error:", err);
    return bad(500, "Error interno del servidor.");
  }
}
