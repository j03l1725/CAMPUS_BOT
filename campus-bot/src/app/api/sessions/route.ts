import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { calculateScore, extractLeadHints } from "@/lib/scoring";

/**
 * POST /api/sessions
 * Called by the frontend after each assistant response to update the session.
 * Body: { session_id, messages: [{role, content}], lead_data?: {...} }
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { session_id, messages, lead_data } = body;

    if (!session_id || !messages) {
      return NextResponse.json({ error: "session_id and messages required" }, { status: 400 });
    }

    // Extract only user messages for scoring
    const userMessages: string[] = messages
      .filter((m: { role: string }) => m.role === "user")
      .map((m: { content: string }) => m.content);

    const messageCount = messages.length;
    const hasContactData = !!(lead_data?.email || lead_data?.telefono);

    // Calculate score
    const scoring = calculateScore(userMessages, hasContactData, messageCount);
    const hints = extractLeadHints(userMessages);

    // Build the row
    const sessionData = {
      session_id,
      score: scoring.score,
      score_breakdown: scoring.breakdown,
      lead_temperature: scoring.temperature,
      intents_detected: scoring.intents,
      messages: messages.slice(-50), // keep last 50 messages max
      message_count: messageCount,
      platform: lead_data?.platform || "web",
      // Lead data (from form or extracted)
      nombre: lead_data?.nombre || null,
      email: lead_data?.email || null,
      telefono: lead_data?.telefono || null,
      carrera_interes: lead_data?.carrera_interes || hints.possible_carrera || null,
      universidad_origen: lead_data?.universidad_origen || hints.possible_universidad || null,
      updated_at: new Date().toISOString(),
    };

    // Upsert: create or update
    const { error } = await supabase
      .from("chat_sessions")
      .upsert(sessionData, { onConflict: "session_id" });

    if (error) {
      console.error("Session upsert error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      score: scoring.score,
      temperature: scoring.temperature,
    });
  } catch (err) {
    console.error("Sessions API error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
