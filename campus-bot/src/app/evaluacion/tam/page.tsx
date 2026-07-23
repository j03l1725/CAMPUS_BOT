import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { supabase } from "@/lib/supabase";
import { verifyParticipantToken, PARTICIPANT_COOKIE } from "@/lib/evaluacion-token";
import TamCuestionario from "@/components/evaluacion/TamCuestionario";

export const metadata = {
  title: "TAM-CB — Estudio CampusBot UTI",
};

export default async function TamPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PARTICIPANT_COOKIE)?.value;
  const verified = await verifyParticipantToken(token);
  if (!verified) redirect("/evaluacion/registro");

  const { data: participante } = await supabase
    .from("evaluation_participants")
    .select("estado")
    .eq("participant_id", verified.participantId)
    .maybeSingle();

  if (!participante) redirect("/evaluacion/registro");
  if (participante.estado === "registrado" || participante.estado === "tareas") {
    redirect("/evaluacion/tareas");
  }
  if (participante.estado === "sus") redirect("/evaluacion/sus");
  if (participante.estado === "completado") redirect("/evaluacion/completado");

  return <TamCuestionario participantId={verified.participantId} />;
}
