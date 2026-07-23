"use client";

import { useState, FormEvent, useEffect } from "react";
import { useRouter } from "next/navigation";

const CARRERAS = [
  "Arquitectura",
  "Diseño",
  "Ingenieria en Tecnologias de la Informacion",
  "Psicologia",
  "Derecho",
  "Administracion",
  "Comunicacion",
  "Educacion",
  "Ingenieria Automotriz",
  "Ingenieria Industrial",
  "Otra",
];

interface FormState {
  nombres: string;
  cedula: string;
  correo: string;
  edad: string;
  carrera_actual: string;
  carrera_otra: string;
  semestre: string;
  ha_homologado_antes: "" | "si" | "no";
  consentimiento_firmado: boolean;
  autoriza_logs: boolean;
}

const initialState: FormState = {
  nombres: "",
  cedula: "",
  correo: "",
  edad: "",
  carrera_actual: "",
  carrera_otra: "",
  semestre: "",
  ha_homologado_antes: "",
  consentimiento_firmado: false,
  autoriza_logs: false,
};

export default function RegistroForm() {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(initialState);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ participant_id: string; next: string } | null>(null);

  useEffect(() => {
    if (!success) return;
    const t = setTimeout(() => router.push(success.next), 2500);
    return () => clearTimeout(t);
  }, [success, router]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  const carreraFinal =
    form.carrera_actual === "Otra" ? form.carrera_otra.trim() : form.carrera_actual;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (form.ha_homologado_antes === "si") {
      setError(
        "Para participar no debes haber iniciado antes un tramite de homologacion. Gracias por tu interes."
      );
      return;
    }
    if (!form.consentimiento_firmado) {
      setError("Debes aceptar el consentimiento informado.");
      return;
    }
    if (form.carrera_actual === "Otra" && !form.carrera_otra.trim()) {
      setError("Escribe el nombre de tu carrera en el campo 'Otra, ¿cual?'.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/evaluacion/registro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombres: form.nombres,
          cedula: form.cedula,
          correo: form.correo,
          edad: Number(form.edad),
          carrera_actual: carreraFinal,
          semestre: Number(form.semestre),
          ha_homologado_antes: false,
          consentimiento_firmado: form.consentimiento_firmado,
          autoriza_logs: form.autoriza_logs,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Error al registrar.");
        return;
      }
      setSuccess({
        participant_id: data.participant_id,
        next: data.next || "/evaluacion/tareas",
      });
    } catch {
      setError("Error de red. Intenta de nuevo.");
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return <SuccessCard participantId={success.participant_id} />;
  }

  return (
    <form onSubmit={handleSubmit} style={styles.form}>
      <div style={styles.header}>
        <div style={styles.badge}>Estudio CampusBot-UTI</div>
        <h1 style={styles.h1}>Registro de Participante</h1>
        <p style={styles.intro}>
          Estas a punto de participar en un estudio sobre canales de informacion para
          homologacion de materias en la Facultad de Ingenieria de la UTI. El estudio dura
          aproximadamente <strong>15 minutos</strong>: resolveras unas tareas cortas usando un
          instructivo PDF y CampusBot, y responderas un cuestionario breve. Tus datos seran
          tratados de forma anonima.
        </p>
      </div>

      {error && <div style={styles.error}>{error}</div>}

      <Section title="Datos personales">
        <div style={styles.row}>
          <Field label="Nombres y apellidos" required>
            <input
              required
              type="text"
              value={form.nombres}
              onChange={(e) => update("nombres", e.target.value)}
              className="registro-input"
              style={styles.input}
              placeholder="Ej: Maria Sanchez"
            />
          </Field>
        </div>

        <div className="registro-grid2" style={styles.grid2}>
          <Field label="Cedula (10 digitos)" required>
            <input
              required
              type="text"
              inputMode="numeric"
              pattern="\d{10}"
              maxLength={10}
              value={form.cedula}
              onChange={(e) => update("cedula", e.target.value.replace(/\D/g, ""))}
              className="registro-input"
              style={styles.input}
              placeholder="1712345678"
            />
          </Field>
          <Field label="Correo institucional" required>
            <input
              required
              type="email"
              value={form.correo}
              onChange={(e) => update("correo", e.target.value)}
              className="registro-input"
              style={styles.input}
              placeholder="nombre@uti.edu.ec"
            />
          </Field>
        </div>
      </Section>

      <Section title="Formacion academica">
        <div className="registro-grid3" style={styles.grid3}>
          <Field label="Edad" required>
            <input
              required
              type="number"
              min={16}
              max={80}
              value={form.edad}
              onChange={(e) => update("edad", e.target.value)}
              className="registro-input"
              style={styles.input}
              placeholder="20"
            />
          </Field>
          <Field label="Carrera actual" required>
            <select
              required
              value={form.carrera_actual}
              onChange={(e) => update("carrera_actual", e.target.value)}
              className="registro-input"
              style={styles.input}
            >
              <option value="">— Selecciona —</option>
              {CARRERAS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Semestre" required>
            <select
              required
              value={form.semestre}
              onChange={(e) => update("semestre", e.target.value)}
              className="registro-input"
              style={styles.input}
            >
              <option value="">—</option>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </Field>
        </div>

        {form.carrera_actual === "Otra" && (
          <div style={styles.row}>
            <Field label="Otra, ¿cual?" required>
              <input
                required
                type="text"
                value={form.carrera_otra}
                onChange={(e) => update("carrera_otra", e.target.value)}
                className="registro-input"
                style={styles.input}
                placeholder="Escribe el nombre exacto de tu carrera"
                autoFocus
              />
              <small style={styles.helper}>
                Escribelo tal como aparece en tu matricula o carnet.
              </small>
            </Field>
          </div>
        )}

        <div style={styles.row}>
          <Field
            label="¿Has iniciado antes un tramite de homologacion en esta universidad?"
            required
          >
            <select
              required
              value={form.ha_homologado_antes}
              onChange={(e) =>
                update(
                  "ha_homologado_antes",
                  e.target.value as FormState["ha_homologado_antes"]
                )
              }
              className="registro-input"
              style={styles.input}
            >
              <option value="">— Selecciona —</option>
              <option value="no">No</option>
              <option value="si">Si</option>
            </select>
            <small style={styles.helper}>
              Si respondes &quot;Si&quot; no podras participar — el estudio requiere
              participantes sin experiencia previa en el tramite.
            </small>
          </Field>
        </div>
      </Section>

      <fieldset style={styles.fieldset}>
        <legend style={styles.legend}>Consentimiento informado</legend>
        <p style={styles.consentText}>
          Acepto participar voluntariamente en el estudio &quot;CampusBot-UTI: evaluacion
          del impacto de un agente virtual en la resolucion de dudas administrativas&quot;.
          Entiendo que: (a) mi participacion es libre y puedo retirarme en cualquier momento
          sin penalizacion, (b) mis datos personales se manejan con cifrado y se reportan
          solo en formato agregado, (c) la sesion puede ser registrada en logs del sistema
          para fines de analisis.
        </p>
        <label style={styles.checkLabel}>
          <input
            type="checkbox"
            checked={form.consentimiento_firmado}
            onChange={(e) => update("consentimiento_firmado", e.target.checked)}
            style={styles.checkbox}
          />
          He leido y acepto el consentimiento informado *
        </label>
        <label style={styles.checkLabel}>
          <input
            type="checkbox"
            checked={form.autoriza_logs}
            onChange={(e) => update("autoriza_logs", e.target.checked)}
            style={styles.checkbox}
          />
          Autorizo el registro de mis interacciones con CampusBot para fines de analisis
        </label>
      </fieldset>

      <button type="submit" disabled={submitting} className="registro-submit" style={styles.submit}>
        {submitting ? "Registrando..." : "Continuar"}
      </button>

      <style>{`
        .registro-input:focus {
          outline: none;
          border-color: #4f46e5 !important;
          box-shadow: 0 0 0 3px rgba(79, 70, 229, 0.15) !important;
          background: #fff !important;
        }
        .registro-submit:hover:not(:disabled) {
          background: linear-gradient(135deg, #4338ca, #3730a3) !important;
          box-shadow: 0 6px 20px rgba(79, 70, 229, 0.35) !important;
          transform: translateY(-1px);
        }
        .registro-submit:disabled {
          opacity: 0.6; cursor: not-allowed;
        }
        @media (max-width: 640px) {
          .registro-grid2, .registro-grid3 { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </form>
  );
}

function SuccessCard({ participantId }: { participantId: string }) {
  return (
    <div style={styles.successCard}>
      <div style={{ fontSize: 42 }} aria-hidden>✓</div>
      <h1 style={styles.successTitle}>Registro exitoso</h1>
      <div style={styles.pidBox}>
        <span style={styles.pidLabel}>Codigo de participante</span>
        <span style={styles.pidValue}>{participantId}</span>
      </div>
      <p style={styles.successHint}>
        Anota este codigo. Te llevaremos al siguiente paso en 2 segundos.
      </p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={styles.section}>
      <h2 style={styles.sectionTitle}>{title}</h2>
      <div style={styles.sectionBody}>{children}</div>
    </section>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label style={styles.label}>
      <span style={styles.labelText}>
        {label} {required && <span style={styles.required}>*</span>}
      </span>
      {children}
    </label>
  );
}

const BLUE = "#4f46e5";
const BLUE_DEEP = "#3730a3";

const styles: Record<string, React.CSSProperties> = {
  form: {
    maxWidth: 760,
    margin: "0 auto",
    padding: 28,
    display: "flex",
    flexDirection: "column",
    gap: 18,
    fontFamily: "'Hanken Grotesk', system-ui, -apple-system, sans-serif",
    background: "#fff",
    borderRadius: 18,
    boxShadow: "0 10px 30px rgba(79, 70, 229, 0.12), 0 2px 6px rgba(55, 48, 163, 0.06)",
    border: "1px solid #e0e7ff",
  },
  header: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
    paddingBottom: 6,
    borderBottom: "1px solid #eef2ff",
  },
  badge: {
    alignSelf: "flex-start",
    padding: "4px 10px",
    background: "#eef2ff",
    color: BLUE,
    borderRadius: 999,
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: 0.3,
    textTransform: "uppercase",
    border: "1px solid #e0e7ff",
  },
  h1: {
    margin: 0,
    fontSize: 26,
    fontWeight: 700,
    color: BLUE_DEEP,
    letterSpacing: -0.3,
  },
  intro: {
    color: "#475569",
    lineHeight: 1.65,
    fontSize: 14,
    margin: 0,
  },
  error: {
    background: "#fee2e2",
    color: "#991b1b",
    padding: "12px 14px",
    borderRadius: 10,
    fontSize: 13,
    border: "1px solid #fecaca",
    fontWeight: 500,
  },
  successCard: {
    maxWidth: 480,
    margin: "60px auto",
    padding: "36px 28px",
    background: "#fff",
    borderRadius: 18,
    border: "1px solid #e0e7ff",
    boxShadow: "0 10px 30px rgba(79, 70, 229, 0.12)",
    textAlign: "center",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 12,
    color: "#10b981",
    fontFamily: "'Hanken Grotesk', system-ui, sans-serif",
  },
  successTitle: {
    margin: 0,
    fontSize: 22,
    fontWeight: 700,
    color: BLUE_DEEP,
  },
  successSub: { margin: 0, fontSize: 13, color: "#64748b" },
  groupPill: {
    padding: "10px 18px",
    color: "#fff",
    borderRadius: 999,
    fontSize: 14,
    fontWeight: 700,
    letterSpacing: 0.3,
  },
  pidBox: {
    marginTop: 6,
    padding: "12px 18px",
    background: "#eef2ff",
    border: "1px dashed #a5b4fc",
    borderRadius: 12,
    display: "flex",
    flexDirection: "column",
    gap: 4,
    minWidth: 220,
  },
  pidLabel: {
    fontSize: 10,
    color: "#3730a3",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    fontWeight: 600,
  },
  pidValue: {
    fontSize: 22,
    fontWeight: 800,
    color: BLUE_DEEP,
    letterSpacing: 1,
    fontFamily: "'Spline Sans Mono', ui-monospace, monospace",
  },
  successHint: { margin: 0, fontSize: 12, color: "#6b7280" },
  section: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
    padding: "14px 16px 16px",
    background: "#f6f7ff",
    borderRadius: 12,
    border: "1px solid #e0e7ff",
  },
  sectionTitle: {
    margin: 0,
    fontSize: 12,
    fontWeight: 700,
    color: BLUE,
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  sectionBody: {
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  row: { display: "flex", flexDirection: "column" },
  grid2: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: 12,
  },
  grid3: {
    display: "grid",
    gridTemplateColumns: "110px 1fr 120px",
    gap: 12,
  },
  label: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
    fontSize: 13,
    color: "#334155",
  },
  labelText: {
    fontSize: 12,
    fontWeight: 600,
    color: "#3730a3",
  },
  required: {
    color: "#4f46e5",
    fontWeight: 700,
  },
  input: {
    padding: "10px 12px",
    fontSize: 14,
    border: "1.5px solid #c7d2fe",
    borderRadius: 10,
    fontWeight: 400,
    color: "#0f172a",
    background: "#fff",
    outline: "none",
    transition: "border-color 0.15s, box-shadow 0.15s, background 0.15s",
    fontFamily: "inherit",
  } as React.CSSProperties,
  helper: { fontWeight: 400, color: "#64748b", fontSize: 12, marginTop: 4 },
  fieldset: {
    border: "1.5px solid #c7d2fe",
    borderRadius: 12,
    padding: 16,
    display: "flex",
    flexDirection: "column",
    gap: 10,
    background: "#f6f7ff",
  },
  legend: {
    padding: "2px 10px",
    fontSize: 12,
    fontWeight: 700,
    color: BLUE,
    background: "#fff",
    borderRadius: 999,
    border: "1px solid #e0e7ff",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  consentText: { fontSize: 13, lineHeight: 1.65, color: "#475569", margin: 0 },
  checkLabel: {
    display: "flex",
    alignItems: "flex-start",
    gap: 8,
    fontSize: 13,
    color: "#334155",
    cursor: "pointer",
    padding: "6px 0",
  },
  checkbox: {
    marginTop: 2,
    accentColor: BLUE,
    width: 16,
    height: 16,
    cursor: "pointer",
  },
  submit: {
    padding: "14px 20px",
    background: "linear-gradient(135deg, #4f46e5, #4338ca)",
    color: "#fff",
    border: "none",
    borderRadius: 12,
    fontSize: 15,
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: "inherit",
    boxShadow: "0 4px 14px rgba(79, 70, 229, 0.25)",
    transition: "all 0.2s ease",
    letterSpacing: 0.3,
  },
};
