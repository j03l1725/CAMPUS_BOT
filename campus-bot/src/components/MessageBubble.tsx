"use client";

import { Bot, User } from "lucide-react";

interface MessageBubbleProps {
  role: "user" | "assistant" | "system" | "data";
  content: string;
}

export default function MessageBubble({ role, content }: MessageBubbleProps) {
  if (role === "user") {
    return (
      <div className="message-row message-row-user">
        <div className="bubble-user animate-fade-in">{content}</div>
        <div className="message-avatar message-avatar-user">
          <User size={14} />
        </div>
      </div>
    );
  }

  return (
    <div className="message-row message-row-bot">
      <div className="message-avatar message-avatar-bot">
        <Bot size={14} />
      </div>
      <div
        className="bubble-bot animate-fade-in"
        dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }}
      />
    </div>
  );
}

/* ---- Limpieza de marcadores internos ----
   Durante el streaming la respuesta llega cortada en pedazos: un marcador
   como "[SUGERENCIA]" puede estar a medio escribir ("[SUGE") y se vería
   crudo en la burbuja. Aquí se eliminan los marcadores completos Y
   cualquier marcador parcial al final del texto, para que el usuario
   nunca vea cómo se forman las pastillas. */
const INTERNAL_MARKERS = ["[SUGERENCIA]", "[CONTACTAR_ASESORA]"];

function stripInternalMarkers(text: string): string {
  // Líneas completas de sugerencia (con o sin salto de línea final)
  let t = text.replace(/\[SUGERENCIA\][^\n]*\n?/g, "");
  t = t.replace(/\[CONTACTAR_ASESORA\]/g, "");
  // Marcador parcial al final (stream cortado a media palabra)
  const idx = t.lastIndexOf("[");
  if (idx !== -1) {
    const tail = t.slice(idx);
    if (INTERNAL_MARKERS.some((m) => m.startsWith(tail))) {
      t = t.slice(0, idx);
    }
  }
  return t.trimEnd();
}

/* ---- Simple Markdown renderer ---- */
function renderMarkdown(text: string): string {
  let html = escapeHtml(stripInternalMarkers(text));

  // Security messages
  html = html.replace(
    /^(⛔|🛡️|⏳)(.*)$/gm,
    '<div style="background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.2);border-radius:8px;padding:8px 12px;margin:6px 0;">$1$2</div>'
  );

  // Headers
  html = html.replace(/^### (.+)$/gm, "<h3>$1</h3>");
  html = html.replace(/^## (.+)$/gm, "<h2>$1</h2>");

  // Bold
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

  // Italic
  html = html.replace(/\*(.+?)\*/g, "<em>$1</em>");

  // Inline code
  html = html.replace(/`(.+?)`/g, "<code>$1</code>");

  // Blockquotes
  html = html.replace(
    /^&gt; (.+)$/gm,
    "<blockquote>$1</blockquote>"
  );

  // Tables
  html = renderTables(html);

  // Unordered lists
  html = html.replace(/^- (.+)$/gm, '<li style="list-style:disc;">$1</li>');
  html = html.replace(
    /(<li[^>]*>.*<\/li>\n?)+/g,
    (match) => `<ul>${match}</ul>`
  );

  // Ordered lists
  html = html.replace(/^\d+\.\s(.+)$/gm, '<li style="list-style:decimal;">$1</li>');

  // Paragraphs (double newline)
  html = html.replace(/\n\n/g, "</p><p>");
  html = `<p>${html}</p>`;

  // Single newlines → <br>
  html = html.replace(/\n/g, "<br>");

  // Clean empty paragraphs
  html = html.replace(/<p>\s*<\/p>/g, "");

  // Extract suggestions
  html = html.replace(
    /\[SUGERENCIA\]\s*(.+?)(?:<br>|$)/g,
    ""
  );

  // Strip advisor-CTA marker (rendered as a button outside the bubble)
  html = html.replace(/\[CONTACTAR_ASESORA\]/g, "");

  // Clean stray <br> left behind where markers used to be
  html = html.replace(/(<br>\s*){2,}/g, "<br>");
  html = html.replace(/<p>(\s|<br>)*<\/p>/g, "");

  return html;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function renderTables(html: string): string {
  const lines = html.split("\n");
  let inTable = false;
  const result: string[] = [];
  let tableRows: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      if (trimmed.replace(/[\s|:-]/g, "").length === 0) {
        continue;
      }
      if (!inTable) {
        inTable = true;
        tableRows = [];
      }
      tableRows.push(trimmed);
    } else {
      if (inTable) {
        result.push(buildTable(tableRows));
        inTable = false;
        tableRows = [];
      }
      result.push(line);
    }
  }
  if (inTable) {
    result.push(buildTable(tableRows));
  }
  return result.join("\n");
}

function buildTable(rows: string[]): string {
  let html = '<div class="table-wrapper"><table><thead><tr>';
  const headerCells = rows[0]
    .split("|")
    .filter(Boolean)
    .map((c) => c.trim());
  for (const cell of headerCells) {
    html += `<th>${cell}</th>`;
  }
  html += "</tr></thead><tbody>";
  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i]
      .split("|")
      .filter(Boolean)
      .map((c) => c.trim());
    html += "<tr>";
    for (const cell of cells) {
      html += `<td>${cell}</td>`;
    }
    html += "</tr>";
  }
  html += "</tbody></table></div>";
  return html;
}
