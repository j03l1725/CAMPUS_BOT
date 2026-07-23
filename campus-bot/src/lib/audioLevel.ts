/**
 * Nivel de amplitud de la voz del avatar (0..1), compartido entre el hook de TTS
 * (que lo escribe desde un AnalyserNode mientras reproduce el audio de ElevenLabs)
 * y el modelo 3D (que lo lee en su useFrame para el lip-sync real).
 */
export const audioLevel = { current: 0 };
