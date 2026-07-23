/**
 * Lead Scoring para CampusBot-UTI
 * Detecta intenciones en mensajes y calcula un score de prospecto.
 */

export interface ScoreBreakdown {
  requisitos: number;
  costos: number;
  plazos: number;
  contacto_datos: number;
  carrera: number;
  universidad_origen: number;
  engagement: number;
  contacto_asesor: number;
  documentacion_extranjero: number;
}

export interface ScoringResult {
  score: number;
  breakdown: ScoreBreakdown;
  temperature: "hot" | "warm" | "cold" | "info";
  intents: string[];
}

// Patterns to detect intents in user messages (Spanish)
const INTENT_PATTERNS: { intent: string; patterns: RegExp[]; points: keyof ScoreBreakdown }[] = [
  {
    intent: "pregunta_requisitos",
    patterns: [
      /requisito/i, /document(o|ación)/i, /qué necesito/i, /qué debo (presentar|entregar|llevar)/i,
      /papeles/i, /carpeta/i, /cédula/i, /bachiller/i, /récord académico/i,
      /malla curricular/i, /sílabo/i, /programa analítico/i, /tercera matrícula/i,
      /certificado/i, /acta de grado/i, /firma/i,
    ],
    points: "requisitos",
  },
  {
    intent: "pregunta_costos",
    patterns: [
      /costo/i, /cuánto (cuesta|vale|cobran|pag)/i, /arancel/i, /pago/i, /precio/i,
      /\$\d+/i, /100 dólares/i, /tarifa/i, /factur/i, /comprobante de pago/i,
    ],
    points: "costos",
  },
  {
    intent: "pregunta_plazos",
    patterns: [
      /cuánto (tarda|demora|tiempo)/i, /plazo/i, /fecha/i, /cuándo/i,
      /días hábiles/i, /semanas/i, /período/i, /calendario/i, /inscripc/i,
      /inicio de semestre/i, /último día/i, /fecha límite/i,
    ],
    points: "plazos",
  },
  {
    intent: "contacto_asesor",
    patterns: [
      /asesor/i, /hablar con alguien/i, /contactar/i, /agendar/i, /cita/i,
      /persona de homologación/i, /oficina/i, /presencial/i, /ir (a|al)/i,
      /dirección/i, /dónde queda/i, /horario de atención/i, /whatsapp/i,
      /llamar/i, /número/i, /teléfono/i,
    ],
    points: "contacto_asesor",
  },
  {
    intent: "menciona_carrera",
    patterns: [
      /carrera/i, /ingeniería/i, /industrial/i, /sistemas/i, /software/i,
      /derecho/i, /psicología/i, /administración/i, /contabilidad/i,
      /educación/i, /arquitectura/i, /ciencias de la salud/i,
    ],
    points: "carrera",
  },
  {
    intent: "menciona_universidad",
    patterns: [
      /vengo de/i, /estudi(é|aba|o) en/i, /universidad de origen/i,
      /otra universidad/i, /politécnica/i, /central/i, /católica/i,
      /salesiana/i, /espe/i, /usfq/i, /puce/i, /uide/i, /udla/i,
      /trasladarme/i, /cambio de universidad/i, /transferencia/i,
    ],
    points: "universidad_origen",
  },
  {
    intent: "documentacion_extranjero",
    patterns: [
      /extranjero/i, /exterior/i, /otro país/i, /apostill/i, /traducid/i,
      /legaliz/i, /pasaporte/i, /visa/i, /venezuela/i, /colombia/i,
      /perú/i, /cuba/i, /internacion/i,
    ],
    points: "documentacion_extranjero",
  },
];

// Points per intent category
const POINTS_MAP: Record<keyof ScoreBreakdown, number> = {
  requisitos: 15,
  costos: 20,
  plazos: 10,
  contacto_datos: 25,
  carrera: 10,
  universidad_origen: 10,
  engagement: 0, // calculated based on message count
  contacto_asesor: 30,
  documentacion_extranjero: 5,
};

/**
 * Analyze a set of user messages and compute a lead score
 */
export function calculateScore(
  userMessages: string[],
  hasContactData: boolean,
  messageCount: number
): ScoringResult {
  const breakdown: ScoreBreakdown = {
    requisitos: 0,
    costos: 0,
    plazos: 0,
    contacto_datos: 0,
    carrera: 0,
    universidad_origen: 0,
    engagement: 0,
    contacto_asesor: 0,
    documentacion_extranjero: 0,
  };

  const detectedIntents: Set<string> = new Set();

  // Analyze each user message
  const allText = userMessages.join(" ");
  for (const { intent, patterns, points } of INTENT_PATTERNS) {
    for (const pattern of patterns) {
      if (pattern.test(allText)) {
        if (breakdown[points] === 0) {
          breakdown[points] = POINTS_MAP[points];
        }
        detectedIntents.add(intent);
        break; // one match per intent category is enough
      }
    }
  }

  // Contact data bonus
  if (hasContactData) {
    breakdown.contacto_datos = POINTS_MAP.contacto_datos;
    detectedIntents.add("proporcionó_datos_contacto");
  }

  // Engagement based on message count
  if (messageCount >= 10) {
    breakdown.engagement = 15;
    detectedIntents.add("engagement_alto");
  } else if (messageCount >= 5) {
    breakdown.engagement = 10;
    detectedIntents.add("engagement_medio");
  }

  const score = Object.values(breakdown).reduce((a, b) => a + b, 0);

  // Temperature classification
  let temperature: ScoringResult["temperature"];
  if (score >= 80) temperature = "hot";
  else if (score >= 50) temperature = "warm";
  else if (score >= 20) temperature = "cold";
  else temperature = "info";

  return {
    score,
    breakdown,
    temperature,
    intents: Array.from(detectedIntents),
  };
}

/**
 * Extract lead-relevant data mentioned in conversation (without a form).
 * Returns partial data that can supplement the registration form data.
 */
export function extractLeadHints(messages: string[]): {
  possible_carrera?: string;
  possible_universidad?: string;
} {
  const text = messages.join(" ");
  const hints: { possible_carrera?: string; possible_universidad?: string } = {};

  // Try to extract career mentions
  const carreraMatch = text.match(
    /(?:carrera de|estudiar|interesa)\s+(ingeniería\s+\w+|derecho|psicología|administración|sistemas|software|industrial)/i
  );
  if (carreraMatch) hints.possible_carrera = carreraMatch[1];

  // Try to extract university mentions
  const uniMatch = text.match(
    /(?:vengo de|estudié en|estudio en|universidad)\s+(la\s+)?([\w\s]+?)(?:\.|,|$)/i
  );
  if (uniMatch) hints.possible_universidad = uniMatch[2]?.trim();

  return hints;
}
