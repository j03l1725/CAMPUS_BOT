"use client";

import { useState, useRef, useCallback, useEffect } from "react";

const SILENCE_TIMEOUT_MS = 1300; // ~1.3s of silence → auto-stop & send

interface UseSpeechRecognitionReturn {
  isListening: boolean;
  transcript: string;
  isSupported: boolean;
  startListening: () => void;
  stopListening: () => void;
  resetTranscript: () => void;
  setKeepAlive: (value: boolean) => void;
}

export function useSpeechRecognition(): UseSpeechRecognitionReturn {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [isSupported, setIsSupported] = useState(false);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const keepAliveRef = useRef(false);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasContentRef = useRef(false);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const startSilenceTimer = useCallback(() => {
    clearSilenceTimer();
    silenceTimerRef.current = setTimeout(() => {
      // Only auto-stop if we have content to send
      if (hasContentRef.current && recognitionRef.current) {
        recognitionRef.current.stop();
        // isListening will be set to false in onend
      }
    }, SILENCE_TIMEOUT_MS);
  }, [clearSilenceTimer]);

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    setIsSupported(!!SpeechRecognition);

    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.lang = "es-ES";
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let finalText = "";
      let interimText = "";

      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          finalText += result[0].transcript;
        } else {
          interimText += result[0].transcript;
        }
      }

      const combined = finalText + interimText;
      setTranscript(combined);
      hasContentRef.current = combined.trim().length > 0;

      // Reset silence timer on every new word
      if (hasContentRef.current) {
        startSilenceTimer();
      }
    };

    recognition.onerror = (event) => {
      console.error("Speech recognition error:", event.error);
      clearSilenceTimer();
      if (event.error !== "aborted" && event.error !== "no-speech") {
        setIsListening(false);
      }
    };

    recognition.onend = () => {
      clearSilenceTimer();

      // In keepAlive mode (live mode), auto-restart after a short delay
      // BUT only if we don't have content to send (if we do, let the
      // auto-send effect handle it, then it restarts via the state machine)
      if (keepAliveRef.current && !hasContentRef.current) {
        setTimeout(() => {
          if (keepAliveRef.current && recognitionRef.current) {
            try {
              recognitionRef.current.start();
              setIsListening(true);
            } catch {
              // Already started
            }
          }
        }, 100);
      } else {
        setIsListening(false);
      }
    };

    recognitionRef.current = recognition;

    return () => {
      keepAliveRef.current = false;
      clearSilenceTimer();
      recognition.abort();
    };
  }, [startSilenceTimer, clearSilenceTimer]);

  const startListening = useCallback(() => {
    if (!recognitionRef.current) return;
    setTranscript("");
    hasContentRef.current = false;
    clearSilenceTimer();
    try {
      recognitionRef.current.start();
      setIsListening(true);
    } catch {
      // Already started
    }
  }, [clearSilenceTimer]);

  const stopListening = useCallback(() => {
    if (!recognitionRef.current) return;
    keepAliveRef.current = false;
    clearSilenceTimer();
    recognitionRef.current.stop();
    setIsListening(false);
  }, [clearSilenceTimer]);

  const resetTranscript = useCallback(() => {
    setTranscript("");
    hasContentRef.current = false;
  }, []);

  const setKeepAlive = useCallback((value: boolean) => {
    keepAliveRef.current = value;
  }, []);

  return {
    isListening,
    transcript,
    isSupported,
    startListening,
    stopListening,
    resetTranscript,
    setKeepAlive,
  };
}
