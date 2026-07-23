/**
 * Extract [SUGERENCIA] lines from an assistant response.
 */
export function parseSuggestions(text: string): {
  suggestions: string[];
  cleanText: string;
} {
  const regex = /\[SUGERENCIA\]\s*(.+)/g;
  const suggestions: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    suggestions.push(match[1].trim());
  }
  const cleanText = text.replace(/\[SUGERENCIA\]\s*.+/g, "").trim();
  return { suggestions, cleanText };
}
