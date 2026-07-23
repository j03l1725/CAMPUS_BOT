"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { audioLevel } from "@/lib/audioLevel";

interface UseTTSReturn {
  isSpeakingTTS: boolean;
  speak: (text: string) => void;
  enqueueChunk: (text: string) => void;
  flushRemaining: () => void;
  stop: () => void;
  isSupported: boolean;
}

/**
 * TTS con voz hiperrealista de ElevenLabs (vía /api/tts).
 * Reproduce frase por frase con Web Audio y expone la amplitud real a [[audioLevel]]
 * para el lip-sync del avatar 3D. Mantiene la misma interfaz que la versión anterior.
 */
export function useTTS(): UseTTSReturn {
  const [isSpeakingTTS, setIsSpeakingTTS] = useState(false);
  const [isSupported, setIsSupported] = useState(false);

  const queueRef = useRef<string[]>([]);
  const bufferRef = useRef("");
  const runningRef = useRef(false);
  const stoppedRef = useRef(false);

  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const AC = typeof window !== "undefined" && (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
    setIsSupported(!!AC);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const getCtx = useCallback((): AudioContext | null => {
    if (typeof window === "undefined") return null;
    if (!ctxRef.current) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctxRef.current = new AC();
      const analyser = ctxRef.current.createAnalyser();
      analyser.fftSize = 1024;
      analyser.connect(ctxRef.current.destination);
      analyserRef.current = analyser;
    }
    if (ctxRef.current.state === "suspended") ctxRef.current.resume().catch(() => {});
    return ctxRef.current;
  }, []);

  const cleanText = useCallback((text: string): string => {
    return text
      .replace(/\[SUGERENCIA\][^\n]*/gi, "")
      .replace(/#{1,6}\s/g, "")
      .replace(/\*\*(.*?)\*\*/g, "$1")
      .replace(/\*(.*?)\*/g, "$1")
      .replace(/`(.*?)`/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[-*]\s/g, "")
      .replace(/\n+/g, ". ")
      .trim();
  }, []);

  // rAF: lee la amplitud del analizador mientras suena la voz → audioLevel
  const startLevelLoop = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    const data = new Uint8Array(analyser.fftSize);
    const tick = () => {
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / data.length); // ~0..0.4
      const target = Math.min(1, rms * 2.6);
      audioLevel.current += (target - audioLevel.current) * 0.4;
      rafRef.current = requestAnimationFrame(tick);
    };
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const stopLevelLoop = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    audioLevel.current = 0;
  }, []);

  const fetchAudio = useCallback(
    async (text: string): Promise<AudioBuffer | null> => {
      const ctx = getCtx();
      if (!ctx) return null;
      const controller = new AbortController();
      abortRef.current = controller;
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      return await ctx.decodeAudioData(arr);
    },
    [getCtx]
  );

  const playBuffer = useCallback((buf: AudioBuffer): Promise<void> => {
    return new Promise((resolve) => {
      const ctx = ctxRef.current;
      const analyser = analyserRef.current;
      if (!ctx || !analyser) return resolve();
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(analyser);
      sourceRef.current = src;
      src.onended = () => {
        if (sourceRef.current === src) sourceRef.current = null;
        resolve();
      };
      startLevelLoop();
      src.start();
    });
  }, [startLevelLoop]);

  // Procesa la cola: descarga (con prefetch de 1) y reproduce en orden.
  const runner = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setIsSpeakingTTS(true);

    let pending: Promise<AudioBuffer | null> | null = null;
    while ((queueRef.current.length > 0 || pending) && !stoppedRef.current) {
      const current = pending ?? (queueRef.current.length ? fetchAudio(queueRef.current.shift()!) : null);
      pending = null;
      if (!current) break;
      // Prefetch siguiente mientras suena el actual
      if (queueRef.current.length > 0) pending = fetchAudio(queueRef.current.shift()!);
      let buf: AudioBuffer | null = null;
      try {
        buf = await current;
      } catch {
        buf = null;
      }
      if (stoppedRef.current) break;
      if (buf) await playBuffer(buf);
    }

    runningRef.current = false;
    stopLevelLoop();
    if (!stoppedRef.current && queueRef.current.length === 0) setIsSpeakingTTS(false);
    if (stoppedRef.current) setIsSpeakingTTS(false);
  }, [fetchAudio, playBuffer, stopLevelLoop]);

  const pushSentences = useCallback((complete: string[]) => {
    for (const s of complete) {
      const clean = cleanText(s);
      if (clean) queueRef.current.push(clean);
    }
    if (queueRef.current.length > 0 && !runningRef.current) {
      stoppedRef.current = false;
      void runner();
    }
  }, [cleanText, runner]);

  const enqueueChunk = useCallback((text: string) => {
    if (!isSupported) return;
    stoppedRef.current = false;
    bufferRef.current += text;
    const sentences = bufferRef.current.split(/(?<=[.!?;:])\s+/);
    if (sentences.length > 1) {
      bufferRef.current = sentences[sentences.length - 1];
      pushSentences(sentences.slice(0, -1));
    }
  }, [isSupported, pushSentences]);

  const flushRemaining = useCallback(() => {
    if (!isSupported) return;
    const remaining = bufferRef.current.trim();
    bufferRef.current = "";
    if (remaining) pushSentences([remaining]);
  }, [isSupported, pushSentences]);

  const speak = useCallback((text: string) => {
    if (!isSupported) return;
    stoppedRef.current = false;
    queueRef.current = [];
    bufferRef.current = "";
    const clean = cleanText(text);
    if (clean) pushSentences(clean.split(/(?<=[.!?;:])\s+/));
  }, [isSupported, cleanText, pushSentences]);

  const stop = useCallback(() => {
    stoppedRef.current = true;
    queueRef.current = [];
    bufferRef.current = "";
    abortRef.current?.abort();
    if (sourceRef.current) {
      try { sourceRef.current.onended = null; sourceRef.current.stop(); } catch { /* noop */ }
      sourceRef.current = null;
    }
    stopLevelLoop();
    runningRef.current = false;
    setIsSpeakingTTS(false);
  }, [stopLevelLoop]);

  return { isSpeakingTTS, speak, enqueueChunk, flushRemaining, stop, isSupported };
}
