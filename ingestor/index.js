import "dotenv/config";
import fs from "fs";
import path from "path";
import pg from "pg";

// =============================================
// Ingestor de Markdown -> pgvector (bge-m3 / Ollama)
// Lee .md de DOCS_DIR, los trocea por secciones (encabezados)
// y guarda embeddings en campus_docs. Reemplaza la ingesta por PDF.
// =============================================
const CHUNK_MAX = 1200;
const CHUNK_MIN = 80;
const BATCH_SIZE = 15;
const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434";
const EMBED_MODEL = process.env.OLLAMA_EMBED_MODEL || "bge-m3";
const DOCS_DIR = process.env.DOCS_DIR || "/docs";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function generateEmbedding(text, retries = 4) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`${OLLAMA_BASE_URL}/api/embed`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: EMBED_MODEL, input: text }),
      });
      if (!res.ok) throw new Error(`Ollama embed ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const data = await res.json();
      const emb = data?.embeddings?.[0];
      if (!emb || emb.length === 0) throw new Error("embedding vacío de Ollama");
      return emb;
    } catch (err) {
      if (attempt === retries) throw err;
      console.log(`      ⏳ Reintento embedding (${attempt + 1}/${retries})...`);
      await sleep(1500 * (attempt + 1));
    }
  }
  throw new Error("Embedding: máximo de reintentos alcanzado");
}

function docTitleFromFile(file) {
  return file.replace(/\.md$/i, "").replace(/[-_]+/g, " ").trim();
}

// Trocea Markdown por secciones (encabezados #..####). Cada chunk lleva un
// header de contexto "Documento / Sección" para mejorar el embedding.
function chunkMarkdown(md, docName) {
  const lines = md.split(/\r?\n/);
  const sections = [];
  let headingPath = [];
  let buf = [];
  const flushSection = () => {
    const text = buf.join("\n").trim();
    if (text) sections.push({ heading: headingPath.filter(Boolean).join(" > "), text });
    buf = [];
  };
  for (const line of lines) {
    const m = line.match(/^(#{1,4})\s+(.*)$/);
    if (m) {
      flushSection();
      const level = m[1].length;
      const title = m[2].replace(/[*_`#>]/g, "").trim();
      headingPath = headingPath.slice(0, level - 1);
      headingPath[level - 1] = title;
    } else {
      buf.push(line);
    }
  }
  flushSection();

  const chunks = [];
  for (const sec of sections) {
    const header = sec.heading
      ? `Documento: ${docName}\nSección: ${sec.heading}`
      : `Documento: ${docName}`;
    const paras = sec.text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    let cur = "";
    const push = () => {
      const t = cur.trim();
      if (t.length >= CHUNK_MIN) {
        chunks.push({
          contenido: `${header}\n\n${t}`,
          metadata: { documento: docName, seccion: sec.heading || "" },
        });
      }
      cur = "";
    };
    for (const p of paras) {
      if (cur && (cur.length + p.length + 2) > CHUNK_MAX) push();
      cur = cur ? cur + "\n\n" + p : p;
      if (cur.length > CHUNK_MAX) push();
    }
    push();
  }
  return chunks;
}

async function insertChunks(chunks) {
  let inserted = 0;
  for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
    const batch = chunks.slice(i, i + BATCH_SIZE);
    const rows = [];
    for (const c of batch) {
      const embedding = await generateEmbedding(c.contenido);
      rows.push({ ...c, embedding });
    }
    const values = [];
    const params = [];
    let p = 1;
    for (const r of rows) {
      values.push(`($${p++}, $${p++}::jsonb, $${p++}::vector)`);
      params.push(r.contenido, JSON.stringify(r.metadata), `[${r.embedding.join(",")}]`);
    }
    await pool.query(
      `INSERT INTO campus_docs (contenido, metadata, embedding) VALUES ${values.join(", ")}`,
      params,
    );
    inserted += rows.length;
    console.log(`   insertados ${inserted}/${chunks.length}`);
  }
  return inserted;
}

async function main() {
  console.log("🚀 Ingestor Markdown — CampusBot");
  console.log("🗑️  Limpiando campus_docs...");
  await pool.query("DELETE FROM campus_docs");

  if (!fs.existsSync(DOCS_DIR)) {
    console.error(`❌ No existe DOCS_DIR: ${DOCS_DIR}`);
    process.exit(1);
  }
  const files = fs.readdirSync(DOCS_DIR).filter((f) => f.toLowerCase().endsWith(".md"));
  console.log(`📚 ${files.length} archivos .md en ${DOCS_DIR}\n`);

  let total = 0;
  for (const file of files) {
    const md = fs.readFileSync(path.join(DOCS_DIR, file), "utf8");
    const docName = docTitleFromFile(file);
    const chunks = chunkMarkdown(md, docName);
    console.log(`📄 ${file} → ${chunks.length} chunks`);
    total += await insertChunks(chunks);
  }

  const { rows } = await pool.query("SELECT count(*)::int AS n FROM campus_docs");
  console.log(`\n✅ Listo. ${total} chunks insertados. Total en BD: ${rows[0].n}`);
  await pool.end();
}

main().catch((e) => {
  console.error("❌ Error:", e);
  process.exit(1);
});
