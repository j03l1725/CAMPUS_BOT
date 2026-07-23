import { supabase } from "@/lib/supabase";

export const runtime = "nodejs";

async function verifyAdmin(req: Request): Promise<boolean> {
  const auth = req.headers.get("Authorization");
  if (!auth) return false;
  const token = auth.replace("Bearer ", "");
  const { data } = await supabase.auth.getUser(token);
  return !!data.user;
}

export async function GET(req: Request) {
  if (!(await verifyAdmin(req))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("evaluation_results")
    .select("*")
    .order("participant_id", { ascending: true });

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ results: data || [] });
}

export async function POST(req: Request) {
  if (!(await verifyAdmin(req))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { data, error } = await supabase
    .from("evaluation_results")
    .upsert(body, { onConflict: "participant_id" })
    .select()
    .single();

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ result: data });
}

export async function DELETE(req: Request) {
  if (!(await verifyAdmin(req))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await req.json();
  const { error } = await supabase
    .from("evaluation_results")
    .delete()
    .eq("id", id);

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ ok: true });
}
