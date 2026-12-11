import { existsSync } from "node:fs";
import { join } from "node:path";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { showPeople } from "../common/privacy.js";
import { RISK_LEVELS } from "../plan/types.js";
import {
  bogotaDate, cop, HAZARD_LABEL, LEVEL_COLOR, LEVEL_LABEL, MEASURE_LABEL, pct, type ZoneReportModel,
} from "./zone-report.model.js";

type Doc = PDFKit.PDFDocument;

// "Arroyo" brand: marine ink, Caribbean sand, arroyo turquoise, guayacan gold (see web docs/design/BRAND.md).
const BRAND = "#0B2E3A";
const BRAND_RAISED = "#123F4E";
const ARROYO = "#0A6B68";
const GLOW = "#2CD1C0";
const GOLD = "#F4B63D";
const SAND = "#F5EFE3";
const INK = "#1B2A2E";
const MUTED = "#55615F";
const RULE = "#DDD3BF";
const MARGIN = 48;
let FONT = "Helvetica";
let BOLD = "Helvetica-Bold";

/**
 * Liberation Sans (SIL OFL, data/fonts) is embedded so Spanish text, arrows and ≤/≥ render; the standard Helvetica
 * only covers WinAnsi. Falls back to Helvetica if the files are missing (the arrows then degrade).
 */
function registerFonts(doc: Doc) {
  const dir = process.env.REPORT_FONT_DIR ?? join(process.cwd(), "data", "fonts");
  const regular = join(dir, "LiberationSans-Regular.ttf");
  const bold = join(dir, "LiberationSans-Bold.ttf");
  if (existsSync(regular) && existsSync(bold)) {
    doc.registerFont("Body", regular);
    doc.registerFont("Body-Bold", bold);
    FONT = "Body";
    BOLD = "Body-Bold";
  } else {
    FONT = "Helvetica";
    BOLD = "Helvetica-Bold";
  }
}

/** Plain-language summary written by the local QVAC model; always labelled as AI-generated. */
export interface ZoneAiSummary {
  text: string;
  model: string;
}

export interface RenderOptions {
  /** Uncompressed streams (tests read the text back). */
  compress?: boolean;
  aiSummary?: ZoneAiSummary;
}

function width(doc: Doc) {
  return doc.page.width - MARGIN * 2;
}

function ensureSpace(doc: Doc, needed: number) {
  if (doc.y + needed > doc.page.height - MARGIN - 30) doc.addPage();
}

function sectionTitle(doc: Doc, text: string) {
  ensureSpace(doc, 60);
  doc.moveDown(0.8);
  doc.font(BOLD).fontSize(13).fillColor(BRAND).text(text, MARGIN, doc.y);
  const y = doc.y + 2;
  doc.moveTo(MARGIN, y).lineTo(MARGIN + width(doc), y).lineWidth(0.8).strokeColor(RULE).stroke();
  doc.moveDown(0.5);
}

/** Base URL of the web app (PUBLIC_APP_URL, else the first trusted origin). */
export function publicBaseUrl(): string {
  return (process.env.PUBLIC_APP_URL || (process.env.TRUSTED_ORIGINS ?? "http://localhost:5173").split(",")[0]).trim().replace(/\/$/, "");
}

/** Public consultation page of a zone, or of the whole city when `zoneId` is omitted. No personal data in the URL. */
export function publicConsultationUrl(zoneId?: string): string {
  return zoneId ? `${publicBaseUrl()}/public?zone=${encodeURIComponent(zoneId)}` : `${publicBaseUrl()}/public`;
}

/** Draws a QR as vector squares on a white card (scans from a printout and stays sharp at any zoom) and links it. */
function drawQr(doc: Doc, url: string, x: number, y: number, size: number, caption: string) {
  const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const quiet = 2;
  const cell = size / (n + quiet * 2);
  doc.roundedRect(x, y, size, size, 4).fill("#FFFFFF");
  doc.fillColor(BRAND);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (qr.modules.get(r, c)) doc.rect(x + (c + quiet) * cell, y + (r + quiet) * cell, cell + 0.2, cell + 0.2).fill();
  }
  doc.link(x, y, size, size, url);
  doc.font(FONT).fontSize(6.5).fillColor("#A9BDC0").text(caption, x - 6, y + size + 3, { width: size + 12, align: "center" });
}

/** Ink banner with the arroyo wave, shared by the zone page and the all-zones cover. */
function banner(doc: Doc) {
  const w = doc.page.width;
  doc.rect(0, 0, w, 92).fill(BRAND);
  doc.save().rect(0, 0, w, 92).clip();
  // Layered waves along the bottom edge.
  for (const [dy, color, opacity] of [[70, BRAND_RAISED, 1], [80, ARROYO, 0.9]] as const) {
    doc.moveTo(0, dy);
    for (let x = 0; x < w; x += 60) doc.bezierCurveTo(x + 15, dy - 8, x + 45, dy + 8, x + 60, dy);
    doc.lineTo(w, 92).lineTo(0, 92).closePath().fillOpacity(opacity).fill(color);
  }
  doc.fillOpacity(1);
  doc.restore();
  doc.moveTo(0, 88).lineWidth(2).strokeColor(GLOW);
  for (let x = 0; x < w; x += 60) doc.bezierCurveTo(x + 15, 80, x + 45, 96, x + 60, 88);
  doc.stroke();
  doc.rect(0, 0, 6, 92).fill(GOLD);
}

function header(doc: Doc, m: ZoneReportModel) {
  banner(doc);
  doc.font(BOLD).fontSize(10).fillColor(GLOW).text("PrevIA · Territorio Previene", MARGIN, 22);
  doc.font(BOLD).fontSize(20).fillColor("#FFFFFF")
    .text(`${m.zone.zoneName ?? m.zone.zoneId}`, MARGIN, 38, { width: width(doc) - 90, ellipsis: true, lineBreak: false });
  doc.font(FONT).fontSize(10).fillColor("#A9BDC0")
    .text(`Zona ${m.zone.zoneId} · Amenaza: ${m.hazardLabel} · Prioridad ${m.zone.priority} de ${m.zoneCount}`, MARGIN, 66, { width: width(doc) - 90 });
  drawQr(doc, publicConsultationUrl(m.zone.zoneId), doc.page.width - MARGIN - 56, 10, 56, "Consulta pública");
  doc.y = 110;
  doc.font(FONT).fontSize(8.5).fillColor(MUTED).text(
    `Generado el ${bogotaDate(m.generatedAt)} (hora de Bogotá) · Edición ${m.ingestionId} · Perfil de riesgo ${m.methodId} · Plan ${m.planId}`,
    MARGIN, doc.y, { width: width(doc) });
}

function kpis(doc: Doc, m: ZoneReportModel) {
  const items: Array<[string, string]> = [
    ["Inmuebles", String(m.totalProperties)],
    ...(showPeople() ? [["Personas en el plan", String(m.zone.peopleCount)] as [string, string]] : []),
    ["Altos y críticos", pct(m.zone.highCriticalProperties, m.totalProperties)],
    ["Índice de prioridad", m.zone.priorityIndex.toFixed(2)],
  ];
  const top = doc.y + 10;
  const w = (width(doc) - (items.length - 1) * 10) / items.length;
  items.forEach(([label, value], i) => {
    const x = MARGIN + i * (w + 10);
    doc.roundedRect(x, top, w, 52, 8).lineWidth(0.8).fillAndStroke("#FFFDF8", RULE);
    doc.rect(x + 10, top, 18, 2.5).fill(GOLD);
    doc.font(BOLD).fontSize(16).fillColor(BRAND).text(value, x + 10, top + 9, { width: w - 20 });
    doc.font(FONT).fontSize(8.5).fillColor(MUTED).text(label, x + 10, top + 33, { width: w - 20 });
  });
  doc.y = top + 62;
}

/** Horizontal bars per level: current situation vs. projected scenario after the plan. */
function distribution(doc: Doc, m: ZoneReportModel) {
  sectionTitle(doc, "Distribución del riesgo");
  doc.font(FONT).fontSize(9).fillColor(MUTED).text(
    "Inmuebles de la zona por nivel de riesgo, hoy y en el escenario proyectado si se aplica el plan.", MARGIN, doc.y, { width: width(doc) });
  doc.moveDown(0.5);
  const labelW = 60;
  const countW = 70;
  const barMax = width(doc) - labelW - countW;
  const max = Math.max(1, ...RISK_LEVELS.flatMap((l) => [m.levelsBefore[l], m.levelsAfter[l]]));
  for (const level of [...RISK_LEVELS].reverse()) {
    ensureSpace(doc, 34);
    const y = doc.y;
    doc.font(BOLD).fontSize(9).fillColor(INK).text(LEVEL_LABEL[level], MARGIN, y + 4, { width: labelW });
    const before = m.levelsBefore[level];
    const after = m.levelsAfter[level];
    const x = MARGIN + labelW;
    doc.roundedRect(x, y, Math.max(2, (before / max) * barMax), 11, 3).fill(LEVEL_COLOR[level]);
    doc.roundedRect(x, y + 13, Math.max(2, (after / max) * barMax), 7, 2).fillOpacity(0.4).fill(LEVEL_COLOR[level]).fillOpacity(1);
    doc.font(FONT).fontSize(8.5).fillColor(INK)
      .text(`${before} → ${after}`, MARGIN + labelW + barMax + 6, y + 4, { width: countW - 6 });
    doc.y = y + 26;
  }
  doc.font(FONT).fontSize(8).fillColor(MUTED).text(
    "Barra gruesa: situación actual (calculado). Barra delgada: escenario proyectado (simulación, no medición).",
    MARGIN, doc.y, { width: width(doc) });
}

interface Column { title: string; width: number; align?: "left" | "right" | "center" }

function table(doc: Doc, columns: Column[], rows: string[][], fontSize = 8.5) {
  const total = columns.reduce((s, c) => s + c.width, 0);
  const scale = width(doc) / total;
  const cols = columns.map((c) => ({ ...c, width: c.width * scale }));
  ensureSpace(doc, 20 + Math.min(rows.length, 4) * 22);
  const drawHeader = () => {
    const y = doc.y;
    doc.rect(MARGIN, y, width(doc), 18).fill(SAND);
    let x = MARGIN;
    for (const c of cols) {
      doc.font(BOLD).fontSize(fontSize).fillColor(INK).text(c.title, x + 4, y + 5, { width: c.width - 8, align: c.align ?? "left" });
      x += c.width;
    }
    doc.y = y + 20;
  };
  drawHeader();
  for (const row of rows) {
    doc.font(FONT).fontSize(fontSize);
    const h = Math.max(...row.map((cell, i) => doc.heightOfString(cell, { width: cols[i].width - 8 }))) + 8;
    if (doc.y + h > doc.page.height - MARGIN - 30) { doc.addPage(); drawHeader(); }
    const y = doc.y;
    let x = MARGIN;
    row.forEach((cell, i) => {
      doc.font(FONT).fontSize(fontSize).fillColor(INK).text(cell, x + 4, y + 4, { width: cols[i].width - 8, align: cols[i].align ?? "left" });
      x += cols[i].width;
    });
    doc.moveTo(MARGIN, y + h).lineTo(MARGIN + width(doc), y + h).lineWidth(0.5).strokeColor(RULE).stroke();
    doc.y = y + h;
  }
}

function plan(doc: Doc, m: ZoneReportModel) {
  sectionTitle(doc, "Plan de prevención");
  doc.font(FONT).fontSize(9).fillColor(INK).text(
    `Medida principal de la zona: ${MEASURE_LABEL[m.zone.measure]} (${m.zone.rule.split(" ")[0] ?? ""}). Las cuatro medidas se evalúan en orden: reubicar, mitigar, vigilar y controlar, comunicar.`,
    MARGIN, doc.y, { width: width(doc) });
  doc.moveDown(0.5);
  const people = showPeople();
  table(doc, [
    { title: "Regla", width: 34 }, { title: "Medida", width: 90 }, { title: "Inmuebles", width: 52, align: "right" },
    ...(people ? [{ title: "Personas", width: 50, align: "right" as const }] : []),
    { title: "Criterio aplicado", width: people ? 290 : 340 },
  ], m.measures.map((l) => [l.ruleId, l.label, String(l.properties), ...(people ? [String(l.people)] : []), l.description]));
}

function target(doc: Doc, m: ZoneReportModel) {
  const t = m.zone.target;
  sectionTitle(doc, "Meta de reducción (escenario proyectado)");
  const lines = [
    `Inmuebles críticos: ${t.criticalBefore} → ${t.criticalAfter} (${t.criticalLowered} salen del nivel crítico).`,
    `Inmuebles que bajan al menos un nivel: ${t.propertiesLowered} (${t.propertiesLoweredByMitigation} por mitigación, ${t.propertiesLoweredByRelocation} por reubicación).`,
    ...(showPeople() ? [
      `Personas en inmuebles críticos: ${t.criticalPeopleBefore} → ${t.criticalPeopleAfter}.`,
      `Población vulnerable en críticos (menores de 5, adultos mayores, discapacidad): ${t.vulnerableCriticalBefore.childrenUnder5}/${t.vulnerableCriticalBefore.olderAdults}/${t.vulnerableCriticalBefore.peopleWithDisability} → ${t.vulnerableCriticalAfter.childrenUnder5}/${t.vulnerableCriticalAfter.olderAdults}/${t.vulnerableCriticalAfter.peopleWithDisability}.`,
    ] : []),
    `Hogares alcanzables por comunicación con autorización: ${m.zone.reachableHouseholds}. Visitas técnicas que genera el plan: ${m.zone.technicalVisits}.`,
  ];
  if (m.visits) lines.push(`Visitas de campo registradas en la edición vigente: ${m.visits.done} realizadas, ${m.visits.pending} pendientes.`);
  doc.font(FONT).fontSize(9).fillColor(INK);
  for (const l of lines) { ensureSpace(doc, 16); doc.text(`•  ${l}`, MARGIN, doc.y, { width: width(doc) }); doc.moveDown(0.2); }
  if (m.zone.sensitivity.length) {
    const people = showPeople();
    doc.moveDown(0.4);
    const label = { optimistic: "Optimista", base: "Base", conservative: "Conservador" } as const;
    table(doc, [
      { title: "Sensibilidad (±20 %)", width: 120 }, { title: "Críticos después", width: 90, align: "right" },
      { title: "Inmuebles que bajan", width: 90, align: "right" },
      ...(people ? [{ title: "Personas", width: 80, align: "right" as const }] : []),
    ], m.zone.sensitivity.map((s) => [label[s.label], String(s.criticalAfter), String(s.propertiesLowered), ...(people ? [String(s.peopleLowered)] : [])]));
  }
}

function cost(doc: Doc, m: ZoneReportModel) {
  const c = m.zone.cost;
  if (!c) return;
  sectionTitle(doc, "Costo de referencia");
  doc.font(FONT).fontSize(9).fillColor(INK).text(
    `Total conocido: ${cop(c.knownTotalCop)}${c.complete ? "" : " (incompleto: faltan cantidades de obra)"}.`, MARGIN, doc.y, { width: width(doc) });
  doc.moveDown(0.4);
  table(doc, [
    { title: "Concepto", width: 200 }, { title: "Cantidad", width: 60, align: "right" }, { title: "Unidad", width: 80 },
    { title: "Subtotal", width: 120, align: "right" },
  ], c.lines.map((l) => [l.item, l.quantity === null ? "Sin dato" : String(l.quantity), l.unit, cop(l.subtotalCop)]));
  if (c.note) doc.moveDown(0.3).font(FONT).fontSize(8).fillColor(MUTED).text(c.note, MARGIN, doc.y, { width: width(doc) });
}

function properties(doc: Doc, m: ZoneReportModel) {
  if (!m.topProperties.length) return;
  sectionTitle(doc, `Inmuebles priorizados (primeros ${m.topProperties.length})`);
  table(doc, [
    { title: "#", width: 24, align: "right" }, { title: "Inmueble", width: 80 }, { title: "Nivel actual", width: 70 },
    { title: "Proyectado", width: 70 }, { title: "Medida principal", width: 130 }, { title: "Personas", width: 54, align: "right" },
  ], m.topProperties.map((p) => [String(p.order), p.propertyId, `${LEVEL_LABEL[p.levelBefore]} (${p.scoreBefore.toFixed(1)})`,
    `${LEVEL_LABEL[p.levelAfter]} (${p.scoreAfter.toFixed(1)})`, MEASURE_LABEL[p.mainMeasure], ...(showPeople() ? [String(p.people)] : [])]));
  doc.moveDown(0.3).font(FONT).fontSize(8).fillColor(MUTED).text(
    "Sin datos personales: solo identificadores de inmueble. La reubicación reduce la exposición; el riesgo físico del sitio original persiste.",
    MARGIN, doc.y, { width: width(doc) });
}

function footers(doc: Doc, note: string) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    // Writing inside the bottom margin would make pdfkit add a page: lift the margin while drawing the footer.
    const bottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = doc.page.height - MARGIN + 4;
    doc.font(FONT).fontSize(7).fillColor(MUTED);
    doc.text(note, MARGIN, y, { width: width(doc) - 70, height: 20, ellipsis: true });
    doc.text(`Página ${i + 1} de ${range.count}`, MARGIN + width(doc) - 60, y, { width: 60, align: "right", lineBreak: false });
    doc.page.margins.bottom = bottom;
  }
}

function aiSummary(doc: Doc, s: ZoneAiSummary) {
  sectionTitle(doc, "Resumen en lenguaje claro");
  doc.font(FONT).fontSize(9.5).fillColor(INK).text(s.text, MARGIN, doc.y, { width: width(doc) });
  doc.moveDown(0.3).font(FONT).fontSize(8).fillColor(MUTED).text(
    `Texto generado con IA local (PrevIA powered by QVAC · ${s.model}). Revisión humana pendiente; las cifras oficiales son las de este reporte.`,
    MARGIN, doc.y, { width: width(doc) });
}

function zoneSection(doc: Doc, m: ZoneReportModel, ai?: ZoneAiSummary) {
  header(doc, m);
  kpis(doc, m);
  if (ai) aiSummary(doc, ai);
  distribution(doc, m);
  plan(doc, m);
  target(doc, m);
  cost(doc, m);
  properties(doc, m);
}

function toBuffer(doc: Doc): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
}

function newDoc(title: string, opts: RenderOptions): Doc {
  const doc = new PDFDocument({
    size: "A4", margin: MARGIN, bufferPages: true, compress: opts.compress ?? true,
    info: { Title: title, Author: "PrevIA · Territorio Previene", Subject: "Reporte de riesgo y plan de prevención por zona" },
  });
  registerFonts(doc);
  return doc;
}

export async function renderZoneReport(m: ZoneReportModel, opts: RenderOptions = {}): Promise<Buffer> {
  const doc = newDoc(`Reporte de zona ${m.zone.zoneId}`, opts);
  const done = toBuffer(doc);
  zoneSection(doc, m, opts.aiSummary);
  footers(doc, m.assumptionsNote);
  doc.end();
  return done;
}

/** Cover with every zone in priority order, then one section per zone. */
export async function renderAllZonesReport(models: ZoneReportModel[], opts: RenderOptions = {}): Promise<Buffer> {
  const doc = newDoc("Reporte de zonas", opts);
  const done = toBuffer(doc);
  const first = models[0];
  banner(doc);
  doc.font(BOLD).fontSize(10).fillColor(GLOW).text("PrevIA · Territorio Previene", MARGIN, 22);
  doc.font(BOLD).fontSize(20).fillColor("#FFFFFF").text("Riesgo y plan de prevención por zona", MARGIN, 38, { width: width(doc) - 90 });
  drawQr(doc, publicConsultationUrl(), doc.page.width - MARGIN - 56, 10, 56, "Consulta pública");
  doc.y = 110;
  if (first) {
    doc.font(FONT).fontSize(8.5).fillColor(MUTED).text(
      `Generado el ${bogotaDate(first.generatedAt)} (hora de Bogotá) · Edición ${first.ingestionId} · Perfil ${first.methodId}`,
      MARGIN, doc.y, { width: width(doc) });
  }
  sectionTitle(doc, "Zonas en orden de intervención");
  table(doc, [
    { title: "Prioridad", width: 62, align: "right" }, { title: "Zona", width: 128 }, { title: "Amenaza", width: 80 },
    { title: "Medida principal", width: 110 }, { title: "Críticos", width: 50, align: "right" },
    { title: "Altos y críticos", width: 70, align: "right" }, { title: "Inmuebles", width: 64, align: "right" },
  ], models.map((m) => [String(m.zone.priority), `${m.zone.zoneName ?? m.zone.zoneId} (${m.zone.zoneId})`,
    m.zone.hazardType ? HAZARD_LABEL[m.zone.hazardType] ?? m.zone.hazardType : "Sin dato", MEASURE_LABEL[m.zone.measure],
    String(m.levelsBefore.critical), pct(m.zone.highCriticalProperties, m.totalProperties), String(m.totalProperties)]));
  for (const m of models) {
    doc.addPage();
    zoneSection(doc, m);
  }
  footers(doc, first?.assumptionsNote ?? "");
  doc.end();
  return done;
}
