/**
 * Shim de Supabase sobre PostgreSQL self-hosted.
 *
 * Reimplementa EXACTAMENTE el subconjunto de la API de `@supabase/supabase-js`
 * que usa este proyecto (query builder de PostgREST, `.rpc()` y `.auth.getUser()`),
 * respaldado por `pg` + JWT. Así el resto del código no cambia: sigue haciendo
 * `supabase.from("tabla").select()...`, `supabase.rpc(...)`, `supabase.auth.getUser(token)`.
 *
 * Solo se usa en el servidor (Node runtime). No importar desde componentes cliente.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { verifyJwt } from "./auth";
import { pool, toVector } from "./db";

// Igual que `@supabase/supabase-js` sin tipos generados: listas devuelven `any[]`
// (para que `.map`/`.reduce` tengan tipado contextual) y `.single()/.maybeSingle()`
// devuelven `any`. Así las rutas no requieren cambios de tipos.
type Res<D> = { data: D; error: { message: string } | null; count: number | null };
type ArrayResult = Res<any[]>;
type SingleResult = Res<any>;
type SupaResult = SingleResult;
interface SingleBuilder extends PromiseLike<SingleResult> {
  single(): SingleBuilder;
  maybeSingle(): SingleBuilder;
}

// Lista blanca de tablas (evita inyección por nombre de tabla en rutas dinámicas).
const ALLOWED_TABLES = new Set([
  "campus_docs",
  "chat_sessions",
  "user_leads",
  "telegram_conversations",
  "evaluation_participants",
  "evaluation_test_responses",
  "evaluation_results",
  "evaluation_facilitator_notes",
  "evaluation_tasks",
  "evaluation_sus",
  "admin_users",
]);

function qIdent(name: string): string {
  const trimmed = name.trim();
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(trimmed)) {
    throw new Error(`Identificador inválido: ${name}`);
  }
  return `"${trimmed}"`;
}

function tableIdent(name: string): string {
  if (!ALLOWED_TABLES.has(name)) throw new Error(`Tabla no permitida: ${name}`);
  return qIdent(name);
}

// Las columnas jsonb reciben objetos/arrays JS; se serializan a texto JSON
// (Postgres castea text -> jsonb en el destino). Las fechas/escalares van tal cual.
function encodeValue(v: unknown): unknown {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  if (typeof v === "object") return JSON.stringify(v);
  return v;
}

const CMP_SQL: Record<string, string> = {
  eq: "=",
  neq: "<>",
  gt: ">",
  gte: ">=",
  lt: "<",
  lte: "<=",
  like: "LIKE",
  ilike: "ILIKE",
};

type Filter =
  | { kind: "cmp"; col: string; op: string; val: unknown }
  | { kind: "in"; col: string; val: unknown[] }
  | { kind: "or"; raw: string };

class QueryBuilder implements PromiseLike<ArrayResult> {
  private table: string;
  private op: "select" | "insert" | "upsert" | "update" | "delete" = "select";
  private columns = "*";
  private wantCount = false;
  private values: unknown = null;
  private onConflict: string | null = null;
  private returning = false;
  private filters: Filter[] = [];
  private orders: { col: string; asc: boolean }[] = [];
  private limitN: number | null = null;
  private offsetN: number | null = null;
  private singleMode: "one" | "maybe" | null = null;

  constructor(table: string) {
    this.table = table;
  }

  select(columns?: string, opts?: { count?: string }): this {
    if (this.op === "select") {
      this.columns = columns && columns.trim() ? columns : "*";
      if (opts?.count === "exact") this.wantCount = true;
    } else {
      // `.select()` encadenado tras un insert/upsert/update => RETURNING *
      this.returning = true;
    }
    return this;
  }

  insert(values: unknown): this {
    this.op = "insert";
    this.values = values;
    return this;
  }
  upsert(values: unknown, opts?: { onConflict?: string }): this {
    this.op = "upsert";
    this.values = values;
    this.onConflict = opts?.onConflict ?? null;
    return this;
  }
  update(values: unknown): this {
    this.op = "update";
    this.values = values;
    return this;
  }
  delete(opts?: { count?: string }): this {
    this.op = "delete";
    if (opts?.count === "exact") this.wantCount = true;
    return this;
  }

  eq(col: string, val: unknown): this { this.filters.push({ kind: "cmp", col, op: "eq", val }); return this; }
  neq(col: string, val: unknown): this { this.filters.push({ kind: "cmp", col, op: "neq", val }); return this; }
  gt(col: string, val: unknown): this { this.filters.push({ kind: "cmp", col, op: "gt", val }); return this; }
  gte(col: string, val: unknown): this { this.filters.push({ kind: "cmp", col, op: "gte", val }); return this; }
  lt(col: string, val: unknown): this { this.filters.push({ kind: "cmp", col, op: "lt", val }); return this; }
  lte(col: string, val: unknown): this { this.filters.push({ kind: "cmp", col, op: "lte", val }); return this; }
  like(col: string, val: string): this { this.filters.push({ kind: "cmp", col, op: "like", val }); return this; }
  ilike(col: string, val: string): this { this.filters.push({ kind: "cmp", col, op: "ilike", val }); return this; }
  in(col: string, val: unknown[]): this { this.filters.push({ kind: "in", col, val }); return this; }
  or(raw: string): this { this.filters.push({ kind: "or", raw }); return this; }
  match(obj: Record<string, unknown>): this {
    for (const [col, val] of Object.entries(obj)) this.filters.push({ kind: "cmp", col, op: "eq", val });
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }): this {
    this.orders.push({ col, asc: opts?.ascending !== false });
    return this;
  }
  limit(n: number): this { this.limitN = n; return this; }
  range(from: number, to: number): this {
    this.offsetN = from;
    this.limitN = to - from + 1;
    return this;
  }
  single(): SingleBuilder { this.singleMode = "one"; return this as unknown as SingleBuilder; }
  maybeSingle(): SingleBuilder { this.singleMode = "maybe"; return this as unknown as SingleBuilder; }

  private buildWhere(params: unknown[]): string {
    if (this.filters.length === 0) return "";
    const clauses: string[] = [];
    for (const f of this.filters) {
      if (f.kind === "cmp") {
        params.push(f.val);
        clauses.push(`${qIdent(f.col)} ${CMP_SQL[f.op] ?? "="} $${params.length}`);
      } else if (f.kind === "in") {
        if (f.val.length === 0) {
          clauses.push("false");
          continue;
        }
        const ph = f.val.map((v) => {
          params.push(v);
          return `$${params.length}`;
        });
        clauses.push(`${qIdent(f.col)} IN (${ph.join(", ")})`);
      } else {
        // .or("col.op.val,col.op.val") — sintaxis PostgREST simple
        const parts = f.raw.split(",").map((p) => p.trim()).filter(Boolean);
        const ors: string[] = [];
        for (const part of parts) {
          const seg = part.split(".");
          if (seg.length < 3) continue;
          const col = seg[0];
          const op = seg[1];
          const val = seg.slice(2).join(".");
          params.push(val);
          ors.push(`${qIdent(col)} ${CMP_SQL[op] ?? "="} $${params.length}`);
        }
        if (ors.length) clauses.push(`(${ors.join(" OR ")})`);
      }
    }
    return clauses.length ? ` WHERE ${clauses.join(" AND ")}` : "";
  }

  private buildSql(): { text: string; params: unknown[] } {
    const params: unknown[] = [];
    const t = tableIdent(this.table);

    if (this.op === "select") {
      const cols =
        this.columns.trim() === "*"
          ? "*"
          : this.columns.split(",").map((c) => qIdent(c)).join(", ");
      let sql = `SELECT ${cols}`;
      if (this.wantCount) sql += `, count(*) OVER()::int AS __full_count`;
      sql += ` FROM ${t}`;
      sql += this.buildWhere(params);
      if (this.orders.length) {
        sql += " ORDER BY " + this.orders.map((o) => `${qIdent(o.col)} ${o.asc ? "ASC" : "DESC"}`).join(", ");
      }
      if (this.limitN !== null) sql += ` LIMIT ${Number(this.limitN)}`;
      if (this.offsetN !== null) sql += ` OFFSET ${Number(this.offsetN)}`;
      return { text: sql, params };
    }

    if (this.op === "insert" || this.op === "upsert") {
      const rows = (Array.isArray(this.values) ? this.values : [this.values]) as Record<string, unknown>[];
      if (rows.length === 0) return { text: "SELECT 1 WHERE false", params };
      const colSet: string[] = [];
      const seen = new Set<string>();
      for (const r of rows) for (const k of Object.keys(r)) if (!seen.has(k)) { seen.add(k); colSet.push(k); }
      const valuesSql: string[] = [];
      for (const r of rows) {
        const ph: string[] = [];
        for (const c of colSet) {
          params.push(encodeValue(r[c]));
          ph.push(`$${params.length}`);
        }
        valuesSql.push(`(${ph.join(", ")})`);
      }
      let sql = `INSERT INTO ${t} (${colSet.map(qIdent).join(", ")}) VALUES ${valuesSql.join(", ")}`;
      if (this.op === "upsert") {
        const conflict = (this.onConflict ?? "").split(",").map((c) => c.trim()).filter(Boolean);
        if (conflict.length) {
          const updates = colSet
            .filter((c) => !conflict.includes(c))
            .map((c) => `${qIdent(c)} = EXCLUDED.${qIdent(c)}`);
          sql += updates.length
            ? ` ON CONFLICT (${conflict.map(qIdent).join(", ")}) DO UPDATE SET ${updates.join(", ")}`
            : ` ON CONFLICT (${conflict.map(qIdent).join(", ")}) DO NOTHING`;
        } else {
          sql += " ON CONFLICT DO NOTHING";
        }
      }
      if (this.returning || this.singleMode) sql += " RETURNING *";
      return { text: sql, params };
    }

    if (this.op === "update") {
      const obj = this.values as Record<string, unknown>;
      const sets: string[] = [];
      for (const [k, v] of Object.entries(obj)) {
        params.push(encodeValue(v));
        sets.push(`${qIdent(k)} = $${params.length}`);
      }
      let sql = `UPDATE ${t} SET ${sets.join(", ")}`;
      sql += this.buildWhere(params);
      if (this.returning || this.singleMode) sql += " RETURNING *";
      return { text: sql, params };
    }

    // delete
    let sql = `DELETE FROM ${t}`;
    sql += this.buildWhere(params);
    if (this.returning || this.singleMode) sql += " RETURNING *";
    return { text: sql, params };
  }

  private async exec(): Promise<SupaResult> {
    try {
      const { text, params } = this.buildSql();
      const res = await pool.query(text, params as never[]);
      let rows = res.rows as Record<string, unknown>[];
      let count: number | null = null;

      if (this.wantCount) {
        if (this.op === "select") {
          count = rows.length > 0 ? Number(rows[0].__full_count) : 0;
          rows = rows.map((r) => {
            const copy = { ...r };
            delete copy.__full_count;
            return copy;
          });
        } else {
          count = res.rowCount ?? 0;
        }
      }

      if (this.singleMode) {
        if (rows.length > 1) return { data: null, error: { message: "Se esperaba una sola fila" }, count };
        if (rows.length === 0) {
          return this.singleMode === "one"
            ? { data: null, error: { message: "No se encontró la fila" }, count }
            : { data: null, error: null, count };
        }
        return { data: rows[0], error: null, count };
      }

      const data = this.op === "select" || this.returning ? rows : null;
      return { data, error: null, count };
    } catch (e) {
      return { data: null, error: { message: e instanceof Error ? e.message : String(e) }, count: null };
    }
  }

  then<TResult1 = ArrayResult, TResult2 = never>(
    onfulfilled?: ((value: ArrayResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): PromiseLike<TResult1 | TResult2> {
    return this.exec().then(onfulfilled as never, onrejected);
  }
}

async function rpc(name: string, params: Record<string, unknown> = {}): Promise<SupaResult> {
  try {
    if (name === "get_admin_stats") {
      const res = await pool.query("SELECT get_admin_stats() AS data");
      return { data: res.rows[0]?.data ?? null, error: null, count: null };
    }
    if (name === "match_campus_docs") {
      const res = await pool.query(
        "SELECT * FROM match_campus_docs($1::vector, $2, $3)",
        [toVector(params.query_embedding as number[]), params.match_threshold, params.match_count]
      );
      return { data: res.rows, error: null, count: null };
    }
    return { data: null, error: { message: `RPC no soportada: ${name}` }, count: null };
  } catch (e) {
    return { data: null, error: { message: e instanceof Error ? e.message : String(e) }, count: null };
  }
}

const auth = {
  async getUser(token: string): Promise<{ data: { user: { id: string; email: string } | null }; error: { message: string } | null }> {
    const payload = verifyJwt(token);
    if (!payload) return { data: { user: null }, error: { message: "Token inválido" } };
    return { data: { user: { id: payload.sub ?? "", email: payload.email ?? "" } }, error: null };
  },
};

export const supabase = {
  from(table: string): QueryBuilder {
    return new QueryBuilder(table);
  },
  rpc,
  auth,
};
