import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { supabase } from "@/lib/supabase";
import { verifyParticipantToken, PARTICIPANT_COOKIE } from "@/lib/evaluacion-token";
import TestTCH from "@/components/evaluacion/TestTCH";

export const metadata = {
  title: "Test TC-H — Estudio CampusBot UTI",
};

export default async function TestPage() {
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
  if (participante.estado === "registrado" || participante.estado === "intervencion") {
    redirect("/evaluacion/intervencion");
  }
  if (participante.estado === "tam") redirect("/evaluacion/tam");
  if (participante.estado === "completado") redirect("/evaluacion/completado");

  const { data: filas } = await supabase
    .from("evaluation_test_responses")
    .select("item_number, respuesta, respuesta_parts")
    .eq("participant_id", verified.participantId);

  const initial: Record<number, { respuesta?: string; respuesta_parts?: unknown; saved?: boolean }> = {};
  for (const f of filas ?? []) {
    initial[Number(f.item_number)] = {
      respuesta: f.respuesta ?? undefined,
      respuesta_parts: f.respuesta_parts ?? undefined,
      saved: true,
    };
  }

  return <TestTCH participantId={verified.participantId} initial={initial} />;
}
