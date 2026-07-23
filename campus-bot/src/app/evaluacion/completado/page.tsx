import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { supabase } from "@/lib/supabase";
import { verifyParticipantToken, PARTICIPANT_COOKIE } from "@/lib/evaluacion-token";

export const metadata = {
  title: "Gracias — Estudio CampusBot UTI",
};

export default async function CompletadoPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PARTICIPANT_COOKIE)?.value;
  const verified = await verifyParticipantToken(token);
  if (!verified) redirect("/evaluacion/registro");

  const { data: p } = await supabase
    .from("evaluation_participants")
    .select("nombres, estado")
    .eq("participant_id", verified.participantId)
    .maybeSingle();

  if (!p) redirect("/evaluacion/registro");
  if (p.estado !== "completado") redirect("/evaluacion");

  const primerNombre = (p.nombres ?? "").split(" ")[0] || "estudiante";

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <div style={styles.check}>✓</div>
        <h1 style={styles.h1}>¡Gracias, {primerNombre}!</h1>
        <p style={styles.p}>
          Has completado todas las fases del estudio: registro, tareas, cuestionario de usabilidad
          (SUS) y cuestionario final. Tu participacion como{" "}
          <strong>{verified.participantId}</strong> queda registrada.
        </p>
        <p style={styles.p}>
          Los datos seran usados unicamente con fines de investigacion academica, de forma anonima
          y agregada. Si tienes alguna duda, contacta al equipo investigador.
        </p>
        <p style={styles.note}>
          Ya puedes cerrar esta ventana. El facilitador te indicara los siguientes pasos.
        </p>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#f9fafb",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    fontFamily: "system-ui, -apple-system, sans-serif",
  },
  card: {
    maxWidth: 560,
    background: "#fff",
    border: "1px solid #e5e7eb",
    borderRadius: 12,
    padding: 40,
    textAlign: "center",
  },
  check: {
    width: 72,
    height: 72,
    borderRadius: "50%",
    background: "#dcfce7",
    color: "#15803d",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 40,
    fontWeight: 700,
    margin: "0 auto 20px",
  },
  h1: { margin: "0 0 16px", fontSize: 24, color: "#111" },
  p: { margin: "0 0 12px", fontSize: 15, lineHeight: 1.6, color: "#374151" },
  note: {
    margin: "20px 0 0",
    fontSize: 13,
    color: "#6b7280",
    fontStyle: "italic",
  },
};
