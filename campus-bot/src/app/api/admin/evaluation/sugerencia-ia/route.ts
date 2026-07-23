import { NextRequest, NextResponse } from "next/server";
import { google } from "@ai-sdk/google";
import { generateText } from "ai";
import { supabase } from "@/lib/supabase";
import { TEST_ITEMS } from "@/lib/evaluacion-items";

const MODEL_ID = "gemini-2.5-flash";

async function verifyAdmin(req: NextRequest): Promise<{ email: string } | NextResponse> {
  const token = req.headers.get("authorization")?.replace("Bearer ", "");
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  return { email: data.user.email ?? data.user.id };
}

/**
 * POST /api/admin/evaluation/sugerencia-ia
 * Body: { participant_id, item_number }
 *
 * Devuelve un puntaje sugerido (0-5) por un LLM siguiendo la rubrica. Esta
 * sugerencia NO se guarda como puntaje final — solo asiste al evaluador humano.
 * Se reporta el modelo usado para trazabilidad metodologica.
 */
export async function POST(req: NextRequest) {
  const authRes = await verifyAdmin(req);
  if (authRes instanceof NextResponse) return authRes;

  const body = await req.json();
  const { participant_id, item_number } = body;
  if (!participant_id || typeof item_number !== "number") {
    return NextResponse.json({ error: "participant_id e item_number requeridos" }, { status: 400 });
  }

  const item = TEST_ITEMS.find((i) => i.number === item_number);
  if (!item) return NextResponse.json({ error: "Item no existe" }, { status: 404 });
  if (item.autoCorregible) {
    return NextResponse.json({ error: "Item auto-corregido, no requiere sugerencia" }, { status: 400 });
  }

  const { data: resp } = await supabase
    .from("evaluation_test_responses")
    .select("respuesta")
    .eq("participant_id", participant_id)
    .eq("item_number", item_number)
    .maybeSingle();

  const respuestaEstudiante = resp?.respuesta ?? "";
  if (!respuestaEstudiante.trim()) {
    return NextResponse.json({ error: "El estudiante no respondio este item" }, { status: 400 });
  }

  const prompt = buildPrompt(item, respuestaEstudiante);

  try {
    const result = await generateText({
      model: google(MODEL_ID),
      system:
        "Eres un asistente que sugiere puntajes siguiendo una rubrica estricta. " +
        "Responde SIEMPRE con un JSON valido con la estructura exacta: " +
        '{"score": <0-5 entero>, "reasoning": "<explicacion breve en espanol, max 3 frases>"}. ' +
        "No anadas texto fuera del JSON, no uses bloques de codigo, no uses markdown.",
      prompt,
      temperature: 0.2,
    });

    const parsed = extractJson(result.text);
    if (!parsed) {
      return NextResponse.json(
        { error: "No se pudo parsear la respuesta del modelo", raw: result.text, model: MODEL_ID },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      model: MODEL_ID,
      suggested_score: Math.max(0, Math.min(5, Math.round(parsed.score))),
      reasoning: parsed.reasoning ?? "",
      disclaimer:
        "Sugerencia automatica del LLM. El puntaje final siempre lo deciden los evaluadores humanos segun la rubrica.",
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: `Error del modelo: ${msg}`, model: MODEL_ID }, { status: 500 });
  }
}

function buildPrompt(item: (typeof TEST_ITEMS)[number], respuesta: string): string {
  const rubricaVF = [
    "5 pts: V/F correcto + justificacion que cita un hecho correcto del documento oficial.",
    "3-4 pts: V/F correcto + justificacion parcial o general.",
    "2 pts: Solo V/F correcto, sin justificacion valida.",
    "1 pt: V/F incorrecto pero justificacion muestra alguna comprension.",
    "0 pts: V/F incorrecto y justificacion ausente o contradictoria.",
  ].join("\n");

  const rubricaSit = [
    "5 pts: Decision correcta + razonamiento alineado con la normativa.",
    "3-4 pts: Decision correcta pero razonamiento debil o incompleto.",
    "1-2 pts: Decision parcialmente correcta.",
    "0 pts: Decision incorrecta.",
  ].join("\n");

  if (item.tipo === "VF") {
    return [
      `ITEM ${item.number} (tipo V/F con justificacion) — Dimension ${item.dimension}`,
      `Enunciado: ${item.enunciado}`,
      `Respuesta correcta: ${item.correctaVF}`,
      `Justificacion modelo: ${item.justificacionModelo}`,
      ``,
      `RUBRICA (0-5 pts):`,
      rubricaVF,
      ``,
      `RESPUESTA DEL ESTUDIANTE:`,
      respuesta,
      ``,
      `Asigna un puntaje entero entre 0 y 5 siguiendo la rubrica. Devuelve solo el JSON.`,
    ].join("\n");
  }

  if (item.tipo === "SITUACIONAL") {
    return [
      `ITEM ${item.number} (tipo situacional abierto) — Dimension ${item.dimension}`,
      `Enunciado: ${item.enunciado}`,
      `Respuesta modelo de referencia: ${item.respuestaModelo}`,
      ``,
      `RUBRICA HOLISTICA (0-5 pts):`,
      rubricaSit,
      ``,
      `RESPUESTA DEL ESTUDIANTE:`,
      respuesta,
      ``,
      `Asigna un puntaje entero entre 0 y 5 siguiendo la rubrica. Devuelve solo el JSON.`,
    ].join("\n");
  }

  return [
    `ITEM ${item.number} — Dimension ${item.dimension}`,
    `Enunciado: ${item.enunciado}`,
    ``,
    `RUBRICA HOLISTICA (0-5 pts):`,
    rubricaSit,
    ``,
    `RESPUESTA DEL ESTUDIANTE:`,
    respuesta,
    ``,
    `Asigna un puntaje entero entre 0 y 5. Devuelve solo el JSON.`,
  ].join("\n");
}

function extractJson(text: string): { score: number; reasoning?: string } | null {
  const cleaned = text
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    const obj = JSON.parse(cleaned);
    if (typeof obj.score === "number") return obj;
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        const obj = JSON.parse(match[0]);
        if (typeof obj.score === "number") return obj;
      } catch {
        return null;
      }
    }
  }
  return null;
}
