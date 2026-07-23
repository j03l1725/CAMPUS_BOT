import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { supabase } from "@/lib/supabase";
import { verifyParticipantToken, PARTICIPANT_COOKIE } from "@/lib/evaluacion-token";
import TareasRunner from "@/components/evaluacion/TareasRunner";
import type { OrdenContrabalance } from "@/lib/eval-tareas";

export const metadata = {
  title: "Tareas — Estudio CampusBot UTI",
};

export default async function TareasPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(PARTICIPANT_COOKIE)?.value;
  const verified = await verifyParticipantToken(token);
  if (!verified) redirect("/evaluacion/registro");

  const { data: p } = await supabase
    .from("evaluation_participants")
    .select("estado, orden_contrabalance")
    .eq("participant_id", verified.participantId)
    .maybeSingle();

  if (!p) redirect("/evaluacion/registro");
  if (p.estado === "sus") redirect("/evaluacion/sus");
  if (p.estado === "tam") redirect("/evaluacion/tam");
  if (p.estado === "completado") redirect("/evaluacion/completado");

  const { data: tasks } = await supabase
    .from("evaluation_tasks")
    .select("tarea_id")
    .eq("participant_id", verified.participantId);

  const doneIds = (tasks ?? []).map((t) => String(t.tarea_id));
  const orden = (p.orden_contrabalance ?? "O1") as OrdenContrabalance;

  return (
    <TareasRunner
      participantId={verified.participantId}
      orden={orden}
      doneIds={doneIds}
    />
  );
}
