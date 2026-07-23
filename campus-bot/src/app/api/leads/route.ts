import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { session_id, platform, nombre, email, telefono, carrera_interes, universidad_origen, accepted_privacy } = body;

    if (!session_id) {
      return NextResponse.json({ error: "session_id is required" }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("user_leads")
      .upsert(
        {
          session_id,
          platform: platform || "web",
          nombre: nombre || null,
          email: email || null,
          telefono: telefono || null,
          carrera_interes: carrera_interes || null,
          universidad_origen: universidad_origen || null,
          accepted_privacy: accepted_privacy || false,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "session_id" }
      )
      .select()
      .single();

    if (error) {
      console.error("Error saving lead:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, lead: data });
  } catch (err) {
    console.error("Leads API error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
