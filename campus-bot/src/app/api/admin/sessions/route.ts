import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export const runtime = "nodejs";

/**
 * GET /api/admin/sessions?token=<access_token>&filter=<temperature>&status=<contact_status>&limit=50&offset=0
 * Returns sessions ordered by score DESC for admin dashboard.
 */
export async function GET(req: NextRequest) {
  const authError = await verifyAdmin(req);
  if (authError) return authError;

  const url = new URL(req.url);
  const filter = url.searchParams.get("filter");
  const statusFilter = url.searchParams.get("status");
  const limit = parseInt(url.searchParams.get("limit") || "50");
  const offset = parseInt(url.searchParams.get("offset") || "0");
  const search = url.searchParams.get("search");

  let query = supabase
    .from("chat_sessions")
    .select("*", { count: "exact" })
    .order("score", { ascending: false })
    .order("updated_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (filter && filter !== "all") {
    query = query.eq("lead_temperature", filter);
  }
  if (statusFilter && statusFilter !== "all") {
    query = query.eq("contact_status", statusFilter);
  }
  if (search) {
    query = query.or(
      `nombre.ilike.%${search}%,email.ilike.%${search}%,telefono.ilike.%${search}%`
    );
  }

  const { data, error, count } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ sessions: data, total: count });
}

/**
 * PATCH /api/admin/sessions
 * Body: { id, contact_status?, admin_notes?, contacted_by? }
 */
export async function PATCH(req: NextRequest) {
  const authError = await verifyAdmin(req);
  if (authError) return authError;

  const body = await req.json();
  const { id, ...updates } = body;

  if (!id) {
    return NextResponse.json({ error: "id required" }, { status: 400 });
  }

  // Only allow safe fields
  const allowed: Record<string, unknown> = {};
  if (updates.contact_status) allowed.contact_status = updates.contact_status;
  if (updates.admin_notes !== undefined) allowed.admin_notes = updates.admin_notes;
  if (updates.contacted_by) allowed.contacted_by = updates.contacted_by;
  if (updates.contact_status === "contacted" || updates.contact_status === "in_process") {
    allowed.contacted_at = new Date().toISOString();
  }

  const { error } = await supabase
    .from("chat_sessions")
    .update(allowed)
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

/**
 * DELETE /api/admin/sessions
 * Body: { id } or { ids: [1,2,3] }
 */
export async function DELETE(req: NextRequest) {
  const authError = await verifyAdmin(req);
  if (authError) return authError;

  const body = await req.json();
  const ids: number[] = body.ids || (body.id ? [body.id] : []);

  if (ids.length === 0) {
    return NextResponse.json({ error: "id or ids required" }, { status: 400 });
  }

  const { error } = await supabase
    .from("chat_sessions")
    .delete()
    .in("id", ids);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, deleted: ids.length });
}

/** Verify the request has a valid Supabase auth token */
async function verifyAdmin(req: NextRequest): Promise<NextResponse | null> {
  const token =
    req.headers.get("authorization")?.replace("Bearer ", "") ||
    new URL(req.url).searchParams.get("token");

  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  }

  return null; // OK
}
