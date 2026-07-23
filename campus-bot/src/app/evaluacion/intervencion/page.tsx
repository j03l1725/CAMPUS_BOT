import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { supabase } from "@/lib/supabase";
import { verifyParticipantToken, PARTICIPANT_COOKIE } from "@/lib/evaluacion-token";
import InstructivoViewer from "@/components/evaluacion/InstructivoViewer";
import ChatbotHandoff from "@/components/evaluacion/ChatbotHandoff";

export const metadata = {
  title: "Intervencion — Estudio CampusBot UTI",
};

export default async function IntervencionPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PARTICIPANT_COOKIE)?.value;
  const verified = await verifyParticipantToken(token);
  if (!verified) redirect("/evaluacion/registro");

  const { data } = await supabase
    .from("evaluation_participants")
    .select("participant_id, grupo, canal_b, estado, intervencion_inicio_at")
    .eq("participant_id", verified.participantId)
    .maybeSingle();
  if (!data) redirect("/evaluacion/registro");

  // Si ya esta en una fase posterior, redirigir
  if (data.estado === "test") redirect("/evaluacion/test");
  if (data.estado === "tam") redirect("/evaluacion/tam");
  if (data.estado === "completado") redirect("/evaluacion/completado");

  if (data.grupo === "A") {
    return (
      <InstructivoViewer
        participantId={data.participant_id}
        startedAt={data.intervencion_inicio_at}
      />
    );
  }

  return (
    <ChatbotHandoff
      participantId={data.participant_id}
      startedAt={data.intervencion_inicio_at}
      canalB={(data.canal_b as "web" | "telegram" | "avatar") || "web"}
    />
  );
}
