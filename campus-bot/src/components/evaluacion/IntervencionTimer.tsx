"use client";

import { useEffect, useState } from "react";

interface Props {
  /** Duracion total en segundos. Default 1200 (20 min). */
  totalSeconds?: number;
  /** Timestamp ISO de inicio. Si no se pasa, arranca al montar. */
  startedAt?: string | null;
  /** Callback cuando llega a 0. */
  onComplete?: () => void;
}

function format(seconds: number): string {
  const m = Math.floor(seconds / 60).toString().padStart(2, "0");
  const s = (seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

export default function IntervencionTimer({
  totalSeconds = 1200,
  startedAt,
  onComplete,
}: Props) {
  const startMs = startedAt ? new Date(startedAt).getTime() : Date.now();
  const [remaining, setRemaining] = useState<number>(() => {
    const elapsed = Math.floor((Date.now() - startMs) / 1000);
    return Math.max(0, totalSeconds - elapsed);
  });

  useEffect(() => {
    const id = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startMs) / 1000);
      const r = Math.max(0, totalSeconds - elapsed);
      setRemaining(r);
      if (r === 0) {
        clearInterval(id);
        onComplete?.();
      }
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startMs, totalSeconds]);

  const pct = (remaining / totalSeconds) * 100;
  const danger = remaining < 120;

  return (
    <div
      style={{
        position: "sticky",
        top: 0,
        zIndex: 10,
        background: "#fff",
        borderBottom: "1px solid #e5e7eb",
        padding: "12px 20px",
        display: "flex",
        alignItems: "center",
        gap: 16,
      }}
    >
      <div style={{ flex: 1 }}>
        <div
          style={{
            fontSize: 13,
            color: "#6b7280",
            marginBottom: 4,
          }}
        >
          Tiempo restante de consulta
        </div>
        <div
          style={{
            height: 6,
            background: "#e5e7eb",
            borderRadius: 3,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${pct}%`,
              height: "100%",
              background: danger ? "#dc2626" : "#4f46e5",
              transition: "width 1s linear",
            }}
          />
        </div>
      </div>
      <div
        style={{
          fontVariantNumeric: "tabular-nums",
          fontSize: 22,
          fontWeight: 700,
          color: danger ? "#dc2626" : "#111",
        }}
      >
        {format(remaining)}
      </div>
    </div>
  );
}
