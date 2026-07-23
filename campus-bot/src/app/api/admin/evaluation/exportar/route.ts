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

/**
 * GET /api/admin/evaluacion/exportar?token=...&tipo=participantes|respuestas|resultados
 * Devuelve CSV para analisis externo (SPSS, R, Excel).
 */
export async function GET(req: NextRequest) {
  const authErr = await verifyAdmin(req);
  if (authErr) return authErr;

  const url = new URL(req.url);
  const tipo = url.searchParams.get("tipo") || "resultados";

  const tables: Record<string, string> = {
    participantes: "evaluation_participants",
    respuestas: "evaluation_test_responses",
    resultados: "evaluation_results",
    notas: "evaluation_facilitator_notes",
    tareas: "evaluation_tasks",
    sus: "evaluation_sus",
  };

  const table = tables[tipo];
  if (!table) return NextResponse.json({ error: "tipo invalido" }, { status: 400 });

  const { data, error } = await supabase.from(table).select("*");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data || data.length === 0) {
    return new NextResponse("sin_datos\n", {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${tipo}.csv"`,
      },
    });
  }

  const headers = Array.from(
    new Set(data.flatMap((row) => Object.keys(row as Record<string, unknown>)))
  );
  const esc = (v: unknown): string => {
    if (v === null || v === undefined) return "";
    if (v instanceof Date) return v.toISOString();
    if (typeof v === "object") return `"${JSON.stringify(v).replace(/"/g, '""')}"`;
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const lines = [headers.join(",")];
  for (const row of data) {
    const rec = row as Record<string, unknown>;
    lines.push(headers.map((h) => esc(rec[h])).join(","));
  }
  const csv = "\uFEFF" + lines.join("\n");

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${tipo}.csv"`,
    },
  });
}
