"use client";

import {
  BookOpen,
  FileText,
  ClipboardList,
  HelpCircle,
  GraduationCap,
  Scale,
  Layers,
  DollarSign,
  Globe,
  RefreshCw,
} from "lucide-react";
import type { ReactNode } from "react";

interface SuggestionChipsProps {
  onChipClick: (text: string) => void;
  /** Versión compacta para el panel lateral del avatar: solo lo esencial. */
  compact?: boolean;
}

type Chip = { icon: ReactNode; label: string; query: string };

const TOPICS: Record<string, Chip> = {
  reqs: {
    icon: <ClipboardList size={15} />,
    label: "Requisitos y documentos",
    query: "¿Qué documentos necesito presentar para solicitar una homologación?",
  },
  steps: {
    icon: <HelpCircle size={15} />,
    label: "Pasos del proceso",
    query: "¿Cuál es el procedimiento paso a paso para homologar materias?",
  },
  types: {
    icon: <Layers size={15} />,
    label: "Tipos de homologación",
    query: "¿Cuáles son los tipos o mecanismos de homologación y cuándo aplica cada uno?",
  },
  cost: {
    icon: <DollarSign size={15} />,
    label: "Plazos y costos",
    query: "¿Cuánto demora el trámite de homologación y qué costos tiene?",
  },
  abroad: {
    icon: <Globe size={15} />,
    label: "Estudios en el extranjero",
    query: "Estudié en una universidad extranjera. ¿Qué consideraciones especiales hay para homologar?",
  },
  change: {
    icon: <RefreshCw size={15} />,
    label: "Cambio de malla",
    query: "La malla curricular cambió recientemente. ¿Cómo afecta esto a lo que puedo homologar?",
  },
  exam: {
    icon: <GraduationCap size={15} />,
    label: "Validación por examen",
    query: "¿Cómo funciona la validación de conocimientos por examen?",
  },
  malla: {
    icon: <BookOpen size={15} />,
    label: "Malla de Ing. Industrial",
    query: "¿Cuáles son las materias de Ingeniería Industrial por niveles?",
  },
  reglam: {
    icon: <Scale size={15} />,
    label: "Reglamento académico",
    query: "¿Qué artículos del Reglamento de Régimen Académico regulan la homologación?",
  },
  proj: {
    icon: <FileText size={15} />,
    label: "Proyectos formativos",
    query: "¿Qué son los Proyectos Formativos y qué contienen?",
  },
};

// Agrupación editorial del rediseño
const GROUPS: { title: string; keys: (keyof typeof TOPICS)[] }[] = [
  { title: "Lo esencial", keys: ["reqs", "steps", "types"] },
  { title: "Costos y casos", keys: ["cost", "abroad", "change"] },
  { title: "Referencia", keys: ["exam", "malla", "reglam", "proj"] },
];

export default function SuggestionChips({ onChipClick, compact = false }: SuggestionChipsProps) {
  if (compact) {
    const keys: (keyof typeof TOPICS)[] = ["reqs", "steps", "cost"];
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%", maxWidth: 440 }}>
        <div className="kicker">Temas frecuentes</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {keys.map((k) => (
            <button key={k} className="chip chip-sm" onClick={() => onChipClick(TOPICS[k].query)} title={TOPICS[k].query}>
              {TOPICS[k].icon}
              {TOPICS[k].label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 18,
        maxWidth: 760,
        margin: "0 auto",
        padding: "0 16px",
        width: "100%",
      }}
    >
      {GROUPS.map((g) => (
        <div key={g.title} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="kicker">{g.title}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {g.keys.map((k) => (
              <button key={k} className="chip" onClick={() => onChipClick(TOPICS[k].query)} title={TOPICS[k].query}>
                {TOPICS[k].icon}
                {TOPICS[k].label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
