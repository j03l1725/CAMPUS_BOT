import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Imagen Docker mínima (server.js + solo las deps usadas).
  output: "standalone",
  // `pg` debe ejecutarse en Node (requires dinámicos) — no empaquetar en el bundle.
  serverExternalPackages: ["pg"],
};

export default nextConfig;
