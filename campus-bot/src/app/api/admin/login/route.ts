import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { verifyPassword, signJwt } from "@/lib/auth";

export const runtime = "nodejs";

/**
 * POST /api/admin/login
 * Body: { email, password }
 * Verifica contra la tabla admin_users (scrypt) y devuelve un JWT (access_token).
 */
export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();
    if (!email || !password) {
      return NextResponse.json({ error: "Email y contraseña requeridos" }, { status: 400 });
    }
    if (!process.env.ADMIN_JWT_SECRET) {
      return NextResponse.json({ error: "Servidor mal configurado (falta ADMIN_JWT_SECRET)" }, { status: 500 });
    }

    const { rows } = await pool.query(
      "SELECT id, email, password_hash FROM admin_users WHERE lower(email) = lower($1) LIMIT 1",
      [String(email).trim()]
    );
    const user = rows[0];
    if (!user || !(await verifyPassword(String(password), user.password_hash))) {
      return NextResponse.json({ error: "Credenciales incorrectas" }, { status: 401 });
    }

    // 30 días: el panel se usa a lo largo del periodo de evaluación; evita que la
    // sesión caduque a media jornada (antes 12 h por defecto → "Invalid token").
    const token = signJwt({ sub: String(user.id), email: user.email }, 60 * 60 * 24 * 30);
    return NextResponse.json({
      access_token: token,
      user: { id: String(user.id), email: user.email },
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error interno" }, { status: 500 });
  }
}
