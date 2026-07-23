import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

/**
 * POST /api/tts  { text }
 * Genera voz con ElevenLabs (la API key vive solo en el servidor) y devuelve MP3.
 */
// Maya: voz femenina en español neutro, entrenada para agentes/asistentes virtuales.
// OJO: en producción manda ELEVENLABS_VOICE_ID del .env del VPS.
const VOICE_ID = process.env.ELEVENLABS_VOICE_ID || "nbcvT3C2tyOd2OsRAtUf"; // Maya
const MODEL_ID = process.env.ELEVENLABS_MODEL_ID || "eleven_turbo_v2_5";

export async function POST(req: NextRequest) {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return NextResponse.json({ error: "TTS no configurado" }, { status: 503 });

  let text = "";
  try {
    ({ text } = await req.json());
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }
  text = (text || "").trim().slice(0, 2500);
  if (!text) return NextResponse.json({ error: "texto vacío" }, { status: 400 });

  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": key,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text,
          model_id: MODEL_ID,
          voice_settings: { stability: 0.5, similarity_boost: 0.8, style: 0.0, use_speaker_boost: true },
        }),
      }
    );

    if (!res.ok) {
      const detail = await res.text();
      console.error("ElevenLabs error", res.status, detail.slice(0, 300));
      return NextResponse.json({ error: "Error de TTS", status: res.status }, { status: 502 });
    }

    const audio = await res.arrayBuffer();
    return new NextResponse(audio, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status: 500 });
  }
}
