import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "CampusBot — Asistente Virtual UTI",
  description:
    "Agente virtual inteligente de la Facultad de Ingeniería de la UTI. Resuelve tus consultas académicas y administrativas al instante.",
  keywords: ["UTI", "universidad", "chatbot", "asistente", "reglamento", "ingeniería"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" data-theme="light" className={`${inter.variable} h-full`}>
      <body style={{ minHeight: "100%", display: "flex", flexDirection: "column" }}>{children}</body>
    </html>
  );
}
