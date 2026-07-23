import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

async function verifyAdmin(req: NextRequest): Promise<NextResponse | null> {
  const token =
    req.headers.get("authorization")?.replace("Bearer ", "") ||
    new URL(req.url).searchParams.get("token");
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  return null;
}

interface Body {
  participant_id: string;
  tarea_id: string;
  acierto: boolean;
  corregido_por?: string;
}

/**
 * POST /api/admin/evaluation/tareas/corregir
 * Marca el acierto (1/0) de una tarea cronometrada.
 */
export async function POST(req: NextRequest) {
  const authErr = await verifyAdmin(req);
  if (authErr) return authErr;

  const body = (await req.json()) as Body;
  if (!body.participant_id || !body.tarea_id || typeof body.acierto !== "boolean") {
    return NextResponse.json({ error: "participant_id, tarea_id y acierto son requeridos" }, { status: 400 });
  }

  const { error } = await supabase
    .from("evaluation_tasks")
    .update({
      acierto: body.acierto,
      corregido_por: body.corregido_por ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("participant_id", body.participant_id)
    .eq("tarea_id", body.tarea_id);

  if (error) {
    console.error("tareas/corregir error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
