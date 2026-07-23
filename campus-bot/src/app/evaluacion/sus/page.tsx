import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { supabase } from "@/lib/supabase";
import { verifyParticipantToken, PARTICIPANT_COOKIE } from "@/lib/evaluacion-token";
import SusCuestionario from "@/components/evaluacion/SusCuestionario";

export const metadata = {
  title: "Usabilidad (SUS) — Estudio CampusBot UTI",
};

export default async function SusPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PARTICIPANT_COOKIE)?.value;
  const verified = await verifyParticipantToken(token);
  if (!verified) redirect("/evaluacion/registro");

  const { data: p } = await supabase
    .from("evaluation_participants")
    .select("estado")
    .eq("participant_id", verified.participantId)
    .maybeSingle();

  if (!p) redirect("/evaluacion/registro");
  if (p.estado === "registrado" || p.estado === "tareas") redirect("/evaluacion/tareas");
  if (p.estado === "tam") redirect("/evaluacion/tam");
  if (p.estado === "completado") redirect("/evaluacion/completado");

  return <SusCuestionario participantId={verified.participantId} />;
}
