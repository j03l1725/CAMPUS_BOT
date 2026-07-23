import { Suspense } from "react";
import RegistroForm from "@/components/evaluacion/RegistroForm";

export const metadata = {
  title: "Registro — Estudio CampusBot UTI",
};

export default function RegistroPage() {
  return (
    <main
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(ellipse at top left, #e0e7ff 0%, transparent 55%), radial-gradient(ellipse at bottom right, #e0e7ff 0%, transparent 50%), #eef2ff",
        padding: "40px 16px",
        fontFamily: "'Hanken Grotesk', system-ui, -apple-system, sans-serif",
      }}
    >
      <Suspense fallback={null}>
        <RegistroForm />
      </Suspense>
    </main>
  );
}
