import "server-only";

import { createUpload } from "@/lib/db/repo";
import { saveUpload } from "@/lib/files/store";

export async function buildDocument(userId: string, input: { filename: string; kind: string; title: string; body: string }) {
  const kind = input.kind.toLowerCase();
  const title = input.title.slice(0, 180) || "Document";
  const body = input.body.slice(0, 40_000);
  let bytes: Uint8Array;
  let mime: string;
  let filename = input.filename.replace(/[^\w.\- ]+/g, "").slice(0, 80) || "document";
  if (kind === "md" || kind === "markdown" || kind === "txt" || kind === "csv") {
    const ext = kind === "markdown" ? "md" : kind;
    if (!filename.endsWith(`.${ext}`)) filename = `${filename}.${ext}`;
    bytes = new TextEncoder().encode(kind === "csv" ? body : `# ${title}\n\n${body}`);
    mime = kind === "csv" ? "text/csv" : "text/plain";
  } else if (kind === "pdf") {
    bytes = await pdfBytes(title, body);
    mime = "application/pdf";
    if (!filename.endsWith(".pdf")) filename += ".pdf";
  } else if (kind === "docx") {
    bytes = await docxBytes(title, body);
    mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    if (!filename.endsWith(".docx")) filename += ".docx";
  } else if (kind === "xlsx") {
    bytes = await xlsxBytes(title, body);
    mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    if (!filename.endsWith(".xlsx")) filename += ".xlsx";
  } else if (kind === "pptx") {
    bytes = await pptxBytes(title, body);
    mime = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    if (!filename.endsWith(".pptx")) filename += ".pptx";
  } else {
    throw new Error("Format accepté : md, txt, csv, pdf, docx, xlsx, pptx.");
  }
  const id = await createUpload({ userId, filename, mime, size: bytes.byteLength });
  await saveUpload(userId, id, bytes);
  return { id, filename, mime };
}

async function pdfBytes(title: string, body: string) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const lines = wrap(`${title}\n\n${body}`, 90);
  let page = pdf.addPage();
  let y = 780;
  for (const line of lines) {
    if (y < 50) {
      page = pdf.addPage();
      y = 780;
    }
    page.drawText(win(line), { x: 48, y, size: 11, font, color: rgb(0.07, 0.07, 0.09) });
    y -= 16;
  }
  return pdf.save();
}

async function docxBytes(title: string, body: string) {
  const { Document, Packer, Paragraph, HeadingLevel } = await import("docx");
  const doc = new Document({
    sections: [{
      children: [
        new Paragraph({ text: title, heading: HeadingLevel.HEADING_1 }),
        ...body.split(/\n/).map((line) => new Paragraph(line)),
      ],
    }],
  });
  return Packer.toBuffer(doc);
}

async function xlsxBytes(title: string, body: string) {
  const ExcelJS = (await import("exceljs")).default;
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(title.slice(0, 28) || "Feuille");
  for (const line of body.split(/\n/)) sheet.addRow(line.split(",").map((cell) => cell.trim()));
  const buffer = await book.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}

async function pptxBytes(title: string, body: string) {
  const PptxGenJS = (await import("pptxgenjs")).default;
  const pptx = new PptxGenJS();
  const slide = pptx.addSlide();
  slide.addText(title, { x: 0.5, y: 0.4, w: 9, h: 1, fontSize: 28 });
  slide.addText(body.slice(0, 1200), { x: 0.5, y: 1.6, w: 9, h: 4, fontSize: 16 });
  const buffer = await pptx.write({ outputType: "nodebuffer" });
  return new Uint8Array(buffer as ArrayBuffer);
}

function wrap(text: string, width: number) {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let rest = paragraph;
    if (!rest) lines.push("");
    while (rest.length > width) {
      lines.push(rest.slice(0, width));
      rest = rest.slice(width);
    }
    if (rest) lines.push(rest);
  }
  return lines.slice(0, 400);
}

function win(text: string) {
  return text.replace(/[^\u0000-\u00ff]/g, "?");
}
