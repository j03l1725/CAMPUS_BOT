import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

/**
 * Vincula un session_id del chatbot a un participant_id de evaluacion.
 * Llamado desde el chatbot web cuando detecta ?participant_id=P-B0X en la URL.
 *
 * Body: { participant_id, session_id }
 *
 * Nota: este endpoint NO requiere cookie firmada — el chatbot se ejecuta en otra
 * pestaña/sesion. La validacion es defensiva: solo permite vincular si participant_id
 * empieza con "P-B" (Grupo B) y aun no esta vinculado.
 */
export async function POST(req: NextRequest) {
  try {
    const { participant_id, session_id } = await req.json();
    if (!participant_id || !session_id) {
      return NextResponse.json({ error: "participant_id y session_id requeridos" }, { status: 400 });
    }
    if (!/^P-B\d+$/.test(participant_id)) {
      return NextResponse.json({ error: "Solo participantes del Grupo B pueden vincular sesion" }, { status: 400 });
    }

    const { data: existing } = await supabase
      .from("evaluation_participants")
      .select("chatbot_session_id")
      .eq("participant_id", participant_id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Participante no encontrado" }, { status: 404 });
    }
    if (existing.chatbot_session_id && existing.chatbot_session_id !== session_id) {
      // Ya hay una sesion vinculada distinta — no sobreescribir
      return NextResponse.json({
        ok: true,
        already_linked: true,
        chatbot_session_id: existing.chatbot_session_id,
      });
    }

    const { error } = await supabase
      .from("evaluation_participants")
      .update({ chatbot_session_id: session_id })
      .eq("participant_id", participant_id);

    if (error) {
      console.error("link-session error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("link-session exception:", err);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
