const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const OLLAMA = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434';
const MODEL = process.env.OLLAMA_EMBED_MODEL || 'bge-m3';
const DOC = 'homologacion guia practica';

async function embed(text) {
  const r = await fetch(OLLAMA + '/api/embed', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: MODEL, input: text }),
  });
  if (!r.ok) throw new Error('embed ' + r.status);
  const d = await r.json();
  const e = d.embeddings && d.embeddings[0];
  if (!e || e.length !== 1024) throw new Error('embedding inválido');
  return e;
}

const chunks = [
  {
    contenido: `Documento: ${DOC}\nSección: Costo y plazos del trámite\n\nEl trámite de homologación de estudios sí tiene costo: el arancel de inscripción es de 100 dólares (USD 100). No es gratuito; se paga antes de presentar la solicitud y se adjunta el comprobante de pago. La duración aproximada del trámite es de 17 días hábiles para el análisis comparativo de contenidos y de hasta 30 días hábiles para la validación de conocimientos.`,
    metadata: { documento: DOC, seccion: 'Costo y plazos del trámite' },
  },
  {
    contenido: `Documento: ${DOC}\nSección: Tipos, requisitos y aprobación\n\nExisten tres mecanismos de homologación: análisis comparativo de contenidos (requiere una equivalencia de contenidos de al menos 80% y solo se puede dentro de los 10 años posteriores a aprobar la materia), validación de conocimientos (mediante un examen, obligatoria cuando pasaron más de 10 años desde que se aprobaron los estudios) y validación por ejercicio profesional (reconoce la experiencia laboral en el campo, para quienes no tienen estudios universitarios previos). La nota mínima para aprobar un componente homologado es de 7 sobre 10. Por validación de conocimientos o por ejercicio profesional se puede homologar hasta el 50% del total de créditos de la carrera. La solicitud se presenta en el Área de Admisiones o Centros de Información y la aprueba el Decano o Director de la facultad o el Coordinador de programa, con el informe de una comisión.`,
    metadata: { documento: DOC, seccion: 'Tipos, requisitos y aprobación' },
  },
  {
    // Desambigua la vía formal (Admisiones) frente a la operativa (SGA): el corpus las
    // tenía en fragmentos separados y el asistente respondía solo la operativa.
    contenido: `Documento: ${DOC}\nSección: Dónde se presenta la solicitud y quién la aprueba\n\nLa solicitud de homologación y los documentos de respaldo se presentan en el Área de Admisiones o en los Centros de Información de la sede. El formulario de solicitud se dirige a la Autoridad Académica responsable de la carrera y se genera por el Sistema de Gestión Académica (SGA), que es la herramienta interna de registro y no la ventanilla de entrega: no se debe confundir el SGA con el lugar donde se presenta el trámite. La aprobación final la otorga el Decano de Facultad, el Director de programa o el Coordinador correspondiente, con el informe previo de una Comisión de Reconocimiento u Homologación integrada por el coordinador de la modalidad y dos docentes especialistas.`,
    metadata: { documento: DOC, seccion: 'Dónde se presenta la solicitud y quién la aprueba' },
  },
];

(async () => {
  // Idempotente: borra inserciones previas de este documento.
  const del = await pool.query("DELETE FROM campus_docs WHERE metadata->>'documento' = $1", [DOC]);
  console.log('borrados previos:', del.rowCount);
  for (const c of chunks) {
    const e = await embed(c.contenido);
    await pool.query(
      'INSERT INTO campus_docs (contenido, metadata, embedding) VALUES ($1, $2::jsonb, $3::vector)',
      [c.contenido, JSON.stringify(c.metadata), '[' + e.join(',') + ']']
    );
    console.log('insertado:', c.metadata.seccion);
  }
  const { rows } = await pool.query("SELECT count(*) FROM campus_docs WHERE metadata->>'documento' = $1", [DOC]);
  console.log('total guia practica:', rows[0].count);
  await pool.end();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
