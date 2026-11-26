import React, { useState } from "react";
import { View } from "react-native";
import WebView from "react-native-webview";
import katex from "katex";
import MarkdownView, { fixLatex } from "./MarkdownView";

interface Props {
  content: string;
  isUser?: boolean;
}

const MATH_PATTERN = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$(?!\$)[^\n$]+(?<!\\)\$)/g;
const HAS_MATH_RE = /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$(?!\$)[^\n$]+(?<!\\)\$)/;
const IS_MATH_TOKEN = /^(\$\$[\s\S]+\$\$|\\\[[\s\S]+\\\]|\\\([\s\S]+\\\)|\$(?!\$)[^\n$]+\$)$/;

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch] || ch));
}

function renderKatexInline(source: string, displayMode: boolean): string {
  const expr = source
    .replace(/^\$\$|\$\$$/g, "")
    .replace(/^\\\[|\\\]$/g, "")
    .replace(/^\\\(|\\\)$/g, "")
    .replace(/^\$|\$$/g, "")
    .trim();
  try {
    return katex.renderToString(expr, { displayMode, throwOnError: false, strict: "ignore" });
  } catch {
    return `<code>${escapeHtml(expr)}</code>`;
  }
}

function formatRichInlineHtml(raw: string): string {
  const parts = raw.split(MATH_PATTERN).filter((p) => p !== "");
  return parts
    .map((part) => {
      if (IS_MATH_TOKEN.test(part)) {
        const display = part.startsWith("$$") || part.startsWith("\\[");
        return renderKatexInline(part, display);
      }
      let html = escapeHtml(part);
      html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
      html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      html = html.replace(/\*([^*]+)\*/g, "<em>$1</em>");
      return html;
    })
    .join("");
}

function splitTableCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells: string[] = [];
  let current = "";
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === "\\" && trimmed[i + 1] === "|") {
      current += "|";
      i++;
    } else if (trimmed[i] === "|") {
      cells.push(current.trim());
      current = "";
    } else {
      current += trimmed[i];
    }
  }
  cells.push(current.trim());
  return cells;
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|") || !trimmed.includes("-")) return false;
  const cells = splitTableCells(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

type Block =
  | { type: "markdown"; text: string }
  | { type: "table_math"; lines: string[] }
  | { type: "display_math"; text: string }
  | { type: "inline_math_para"; text: string };

function parseBlocks(source: string): Block[] {
  const lines = source.split(/\r?\n/);
  const blocks: Block[] = [];
  let mdBuffer: string[] = [];

  const flushMd = () => {
    const joined = mdBuffer.join("\n").trim();
    if (joined) blocks.push({ type: "markdown", text: joined });
    mdBuffer = [];
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // 1. Code fence block — pass straight to MarkdownView intact
    if (/^\s*```/.test(line)) {
      mdBuffer.push(line);
      i++;
      while (i < lines.length) {
        mdBuffer.push(lines[i]);
        if (/^\s*```/.test(lines[i])) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }

    // 2. GFM Table block (header + separator + rows)
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const tableLines = [line, lines[i + 1]];
      let j = i + 2;
      while (j < lines.length && lines[j].trim().includes("|") && !/^\s*$/.test(lines[j])) {
        tableLines.push(lines[j]);
        j++;
      }
      const rawTable = tableLines.join("\n");
      if (HAS_MATH_RE.test(rawTable)) {
        flushMd();
        blocks.push({ type: "table_math", lines: tableLines });
      } else {
        mdBuffer.push(...tableLines);
      }
      i = j;
      continue;
    }

    // 3. Multi-line or single-line $$ ... $$ display math block
    if (/^\s*\$\$/.test(line)) {
      const trimmed = line.trim();
      if (trimmed.length > 4 && trimmed.endsWith("$$")) {
        flushMd();
        blocks.push({ type: "display_math", text: trimmed });
        i++;
        continue;
      }
      const mathLines = [line];
      let j = i + 1;
      let closed = false;
      while (j < lines.length) {
        mathLines.push(lines[j]);
        if (lines[j].trim().endsWith("$$")) {
          closed = true;
          j++;
          break;
        }
        j++;
      }
      if (closed) {
        flushMd();
        blocks.push({ type: "display_math", text: mathLines.join("\n").trim() });
        i = j;
        continue;
      }
    }

    // 4. Line with inline math ($...$) outside tables/code blocks
    if (HAS_MATH_RE.test(line)) {
      flushMd();
      blocks.push({ type: "inline_math_para", text: line });
      i++;
      continue;
    }

    mdBuffer.push(line);
    i++;
  }

  flushMd();
  return blocks;
}

const AUTO_HEIGHT_SCRIPT = `<script>
function post(){
  var el=document.getElementById("root");
  if(!el)return;
  var h=Math.ceil(el.getBoundingClientRect().height);
  if(h>0&&window.ReactNativeWebView){window.ReactNativeWebView.postMessage(String(h+4));}
}
window.addEventListener("load",post);
if(window.ResizeObserver){new ResizeObserver(post).observe(document.getElementById("root"));}
setTimeout(post,50);setTimeout(post,220);setTimeout(post,600);
</script>`;

function AutoHeightWebView({ html, initialHeight }: { html: string; initialHeight: number }) {
  const [height, setHeight] = useState(initialHeight);

  return (
    <WebView
      source={{ html }}
      originWhitelist={["*"]}
      javaScriptEnabled
      scrollEnabled={false}
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      onMessage={(event) => {
        const next = Number(event.nativeEvent.data);
        if (Number.isFinite(next) && next > 16 && Math.abs(next - height) > 2) {
          setHeight(Math.min(next, 1400));
        }
      }}
      style={{ width: "100%", height, backgroundColor: "transparent" }}
    />
  );
}

function TableMathBlock({ lines, isUser }: { lines: string[]; isUser: boolean }) {
  const headers = splitTableCells(lines[0]);
  const sepCells = splitTableCells(lines[1]);
  const alignments = sepCells.map((c) => {
    if (c.startsWith(":") && c.endsWith(":")) return "center";
    if (c.endsWith(":")) return "right";
    return "left";
  });
  const bodyRows = lines.slice(2).map(splitTableCells);

  const theadHtml = `<tr>${headers
    .map((h, idx) => `<th style="text-align:${alignments[idx] || "left"}">${formatRichInlineHtml(h)}</th>`)
    .join("")}</tr>`;
  const tbodyHtml = bodyRows
    .map(
      (row) =>
        `<tr>${headers
          .map(
            (_, idx) =>
              `<td style="text-align:${alignments[idx] || "left"}">${formatRichInlineHtml(row[idx] || "")}</td>`
          )
          .join("")}</tr>`
    )
    .join("");

  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.css"><style>
  html,body{margin:0;padding:0;background:transparent;color:${isUser ? "#e4e0ea" : "#f0eee3"};font:13.5px/1.5 -apple-system,BlinkMacSystemFont,sans-serif;}
  #root{width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;padding:4px 0;}
  table{border-collapse:collapse;width:max-content;min-width:100%;background:#080808;border:1px solid #222222;border-radius:8px;overflow:hidden;}
  th{background:#121212;color:#e04856;font-weight:700;font-size:12.5px;padding:9px 12px;border-bottom:1px solid #222222;border-right:1px solid #161616;white-space:nowrap;}
  td{padding:9px 12px;border-bottom:1px solid #161616;border-right:1px solid #161616;vertical-align:middle;white-space:nowrap;}
  tr:last-child td{border-bottom:none;}
  th:last-child,td:last-child{border-right:none;}
  tr:nth-child(even) td{background:rgba(255,255,255,0.02);}
  code{background:#111111;border:1px solid #222222;border-radius:4px;padding:1px 5px;color:#f28b93;font-size:12px;}
  .katex{font-size:1.05em;}
  </style></head><body><div id="root"><table><thead>${theadHtml}</thead><tbody>${tbodyHtml}</tbody></table></div>${AUTO_HEIGHT_SCRIPT}</body></html>`;

  const estHeight = Math.min(48 + bodyRows.length * 42, 600);
  return <AutoHeightWebView html={html} initialHeight={estHeight} />;
}

function DisplayMathBlock({ text, isUser }: { text: string; isUser: boolean }) {
  const rendered = renderKatexInline(text, true);
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.css"><style>
  html,body{margin:0;padding:0;background:transparent;color:${isUser ? "#e4e0ea" : "#f0eee3"};font-size:15.5px;overflow:hidden;}
  #root{max-width:100%;overflow-x:auto;padding:6px 0;text-align:center;}
  .katex-display{margin:0!important;}
  </style></head><body><div id="root">${rendered}</div>${AUTO_HEIGHT_SCRIPT}</body></html>`;
  return <AutoHeightWebView html={html} initialHeight={64} />;
}

function InlineMathParagraph({ text, isUser }: { text: string; isUser: boolean }) {
  const isHeading = /^#{1,3}\s+/.test(text);
  const headingMatch = text.match(/^(#{1,3})\s+([\s\S]+)$/);
  const cleanText = headingMatch ? headingMatch[2] : text;
  const isBullet = /^\s*[-*]\s+/.test(cleanText);
  const bodyHtml = formatRichInlineHtml(isBullet ? cleanText.replace(/^\s*[-*]\s+/, "• ") : cleanText);

  const fontSize = headingMatch ? (headingMatch[1].length === 1 ? 19 : headingMatch[1].length === 2 ? 17 : 15.5) : 14.5;
  const fontWeight = isHeading ? 700 : 400;

  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.css"><style>
  html,body{margin:0;padding:0;background:transparent;color:${isHeading ? "#ffffff" : isUser ? "#e4e0ea" : "#f0eee3"};font:${fontWeight} ${fontSize}px/1.6 -apple-system,BlinkMacSystemFont,sans-serif;}
  #root{padding:2px 0 4px;word-wrap:break-word;overflow-x:auto;}
  code{background:#111111;border:1px solid #222222;border-radius:4px;padding:1px 5px;color:#f28b93;font-size:12.5px;}
  .katex{font-size:1.05em;}
  </style></head><body><div id="root">${bodyHtml}</div>${AUTO_HEIGHT_SCRIPT}</body></html>`;

  return <AutoHeightWebView html={html} initialHeight={34} />;
}

export default function MathMarkdown({ content, isUser = false }: Props) {
  const normalized = fixLatex(content);
  const blocks = parseBlocks(normalized);

  if (blocks.length === 1 && blocks[0].type === "markdown") {
    return <MarkdownView content={blocks[0].text} isUser={isUser} />;
  }

  return (
    <View style={{ width: "100%" }}>
      {blocks.map((block, index) => {
        if (block.type === "markdown") {
          return <MarkdownView key={`md-${index}`} content={block.text} isUser={isUser} />;
        }
        if (block.type === "table_math") {
          return <TableMathBlock key={`tbl-${index}`} lines={block.lines} isUser={isUser} />;
        }
        if (block.type === "display_math") {
          return <DisplayMathBlock key={`dm-${index}`} text={block.text} isUser={isUser} />;
        }
        return <InlineMathParagraph key={`im-${index}`} text={block.text} isUser={isUser} />;
      })}
    </View>
  );
}
