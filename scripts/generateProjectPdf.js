const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const markdownPath = path.join(root, "SKILLSPHERE_PROJECT_DOCUMENTATION.md");
const htmlPath = path.join(root, "SKILLSPHERE_PROJECT_DOCUMENTATION.html");
const pdfPath = path.join(root, "SKILLSPHERE_PROJECT_DOCUMENTATION.pdf");
const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";

const escapeHtml = (value) => value
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;");

const inline = (value) => escapeHtml(value)
  .replace(/`([^`]+)`/g, "<code>$1</code>")
  .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
  .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

const lines = fs.readFileSync(markdownPath, "utf8").replace(/\r/g, "").split("\n");
const output = [];
let paragraph = [];
let listType = null;
let inCode = false;
let code = [];
let tableRows = [];

const flushParagraph = () => {
  if (paragraph.length) output.push(`<p>${inline(paragraph.join(" "))}</p>`);
  paragraph = [];
};
const closeList = () => {
  if (listType) output.push(`</${listType}>`);
  listType = null;
};
const flushTable = () => {
  if (!tableRows.length) return;
  const rows = tableRows.filter((row) => !/^\|?\s*:?-{3,}/.test(row));
  output.push("<table>");
  rows.forEach((row, index) => {
    const cells = row.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
    const tag = index === 0 ? "th" : "td";
    output.push(`<tr>${cells.map((cell) => `<${tag}>${inline(cell)}</${tag}>`).join("")}</tr>`);
  });
  output.push("</table>");
  tableRows = [];
};

for (const line of lines) {
  if (line.startsWith("```")) {
    flushParagraph(); closeList(); flushTable();
    if (inCode) {
      output.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
      code = [];
    }
    inCode = !inCode;
    continue;
  }
  if (inCode) { code.push(line); continue; }
  if (/^\|/.test(line.trim())) { flushParagraph(); closeList(); tableRows.push(line); continue; }
  flushTable();
  if (!line.trim()) { flushParagraph(); closeList(); continue; }
  const heading = line.match(/^(#{1,3})\s+(.+)$/);
  if (heading) {
    flushParagraph(); closeList();
    const level = heading[1].length;
    output.push(`<h${level}>${inline(heading[2])}</h${level}>`);
    continue;
  }
  const bullet = line.match(/^\s*[-*]\s+(.+)$/);
  const numbered = line.match(/^\s*\d+\.\s+(.+)$/);
  if (bullet || numbered) {
    flushParagraph();
    const nextType = bullet ? "ul" : "ol";
    if (listType !== nextType) { closeList(); listType = nextType; output.push(`<${listType}>`); }
    output.push(`<li>${inline((bullet || numbered)[1])}</li>`);
    continue;
  }
  paragraph.push(line.trim());
}
flushParagraph(); closeList(); flushTable();

const html = `<!doctype html><html><head><meta charset="utf-8"><title>SkillSphere Project Documentation</title>
<style>
@page { size: A4; margin: 18mm 17mm 19mm; }
* { box-sizing: border-box; }
body { color: #172235; font: 10pt/1.52 "Segoe UI", Arial, sans-serif; }
h1 { color: #102c43; font-size: 27pt; margin: 0 0 17pt; padding-bottom: 10pt; border-bottom: 3px solid #16a9a0; }
h2 { color: #087f83; font-size: 16pt; margin: 22pt 0 8pt; page-break-after: avoid; }
h3 { color: #253d57; font-size: 12pt; margin: 15pt 0 5pt; page-break-after: avoid; }
p { margin: 5pt 0 9pt; }
ul, ol { padding-left: 21pt; margin: 5pt 0 10pt; }
li { margin: 2pt 0; }
table { width: 100%; border-collapse: collapse; margin: 8pt 0 14pt; font-size: 9pt; page-break-inside: avoid; }
th { background: #123b50; color: white; text-align: left; }
th, td { border: 1px solid #ccd7df; padding: 6pt 7pt; vertical-align: top; }
tr:nth-child(even) td { background: #f2f7f8; }
code { font: 8.5pt Consolas, "Courier New", monospace; background: #eef3f6; padding: 1pt 3pt; border-radius: 2pt; }
pre { background: #102333; color: #eaf5f8; padding: 10pt; white-space: pre-wrap; overflow-wrap: anywhere; page-break-inside: avoid; }
pre code { background: none; color: inherit; padding: 0; }
a { color: #087f83; text-decoration: none; }
h2 { page-break-before: auto; }
</style></head><body>${output.join("\n")}</body></html>`;

fs.writeFileSync(htmlPath, html, "utf8");
if (!fs.existsSync(edgePath)) throw new Error(`Microsoft Edge not found at ${edgePath}`);
const result = spawnSync(edgePath, ["--headless", "--disable-gpu", "--no-first-run", "--no-pdf-header-footer", `--print-to-pdf=${pdfPath}`, pathToFileURL(htmlPath).href], { stdio: "inherit", timeout: 60000 });
if (result.error) throw result.error;
if (result.status !== 0 || !fs.existsSync(pdfPath)) throw new Error("Edge failed to create the PDF.");
console.log(`Created ${pdfPath}`);
