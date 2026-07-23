import { Pool, type QueryResultRow } from "pg";

/**
 * Pool de PostgreSQL compartido (self-hosted, reemplaza a Supabase).
 * Se cachea en globalThis para no abrir un pool nuevo en cada hot-reload de dev.
 */
const globalForPool = globalThis as unknown as { __campusPool?: Pool };

export const pool =
  globalForPool.__campusPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

if (!globalForPool.__campusPool) globalForPool.__campusPool = pool;

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<{ rows: T[]; rowCount: number }> {
  const res = await pool.query(text, params as never[]);
  return { rows: res.rows as T[], rowCount: res.rowCount ?? 0 };
}

/** Convierte un array de floats al literal de pgvector: `[0.1,0.2,...]`. */
export function toVector(values: number[]): string {
  return `[${values.join(",")}]`;
}
