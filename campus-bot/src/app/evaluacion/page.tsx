import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { supabase } from "@/lib/supabase";
import { verifyParticipantToken, PARTICIPANT_COOKIE } from "@/lib/evaluacion-token";

const NEXT_BY_ESTADO: Record<string, string> = {
  registrado: "/evaluacion/tareas",
  tareas: "/evaluacion/tareas",
  sus: "/evaluacion/sus",
  tam: "/evaluacion/tam",
  completado: "/evaluacion/completado",
  abandonado: "/evaluacion/registro",
  // estados legados del diseño A/B (por si quedaran filas viejas)
  intervencion: "/evaluacion/tareas",
  test: "/evaluacion/tareas",
};

export default async function EvaluacionEntryPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PARTICIPANT_COOKIE)?.value;
  const verified = await verifyParticipantToken(token);

  if (!verified) {
    redirect("/evaluacion/registro");
  }

  const { data } = await supabase
    .from("evaluation_participants")
    .select("estado")
    .eq("participant_id", verified.participantId)
    .maybeSingle();

  const estado = data?.estado ?? "registrado";
  redirect(NEXT_BY_ESTADO[estado] ?? "/evaluacion/registro");
}
