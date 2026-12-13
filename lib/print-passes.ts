import qrcode from "qrcode-generator";
import { passNumber, ticketLink } from "./pass-code";

type PrintablePass = { id: number; name: string; token: string; passType?: "Normal" | "VIP" };
const mm = 72 / 25.4;
const ticketWidth = 170 * mm;
const ticketHeight = 60 * mm;
const qrSize = 26 * mm;
const qrMid = 148.5 * mm;
const scale = 2040 / ticketWidth;

export const ticketsPerSheet = 4;

export function download(href: string, filename: string) {
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  link.click();
}

function makeQr(pass: PrintablePass) {
  const qr = qrcode(0, "M");
  qr.addData(ticketLink(pass.token, window.location.origin));
  qr.make();
  return qr;
}

function dynamicText(pass: PrintablePass) {
  const canvas = document.createElement("canvas");
  canvas.width = 2040;
  canvas.height = 168;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser cannot generate the ticket.");
  context.fillStyle = "#f8e8d4";
  context.font = "48px system-ui, sans-serif";
  context.fillText(pass.name, 22 * scale, 94, 900);
  context.font = "bold 32px system-ui, sans-serif";
  context.fillStyle = pass.passType === "VIP" ? "#ffd584" : "#f8e8d4";
  if (pass.passType === "VIP") context.fillText("VIP PASS", 1100, 94);
  context.font = "36px monospace";
  context.textAlign = "center";
  context.fillText(passNumber(pass.id), qrMid * scale, 23);
  return canvas;
}

function eventDetails() {
  const canvas = document.createElement("canvas");
  canvas.width = 2040;
  canvas.height = 720;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser cannot generate the ticket.");
  context.beginPath();
  context.roundRect(80, 443, 1020, 72, 10);
  context.fillStyle = "#110e13";
  context.fill();
  context.strokeStyle = "#845b3a";
  context.lineWidth = 2;
  context.stroke();
  context.fillStyle = "#e0c6af";
  context.font = "bold 24px Arial, sans-serif";
  context.fillText("29", 99, 482);
  const dateWidth = context.measureText("29").width;
  context.font = "bold 14px Arial, sans-serif";
  context.fillText("th", 99 + dateWidth - 4, 469);
  context.font = "bold 24px Arial, sans-serif";
  context.fillText(" DECEMBER · 7 PM TO 10 PM · STUDIO XO, KANPUR", 99 + dateWidth + 18, 482);
  return canvas;
}

export async function downloadTicket(pass: PrintablePass) {
  const background = new Image();
  background.src = "/ticket-background.png";
  await background.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 2040;
  canvas.height = 720;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser cannot generate the ticket.");
  context.drawImage(background,0,0,canvas.width,canvas.height);
  context.drawImage(eventDetails(),0,0);
  context.drawImage(dynamicText(pass),0,550);
  const qr = makeQr(pass);
  const count = qr.getModuleCount();
  const step = Math.floor(qrSize * scale / (count+8));
  const size = step * (count+8);
  const left = Math.round(qrMid * scale - size/2);
  const top = Math.round(720 - 53 * scale - size);
  context.fillStyle = "#fff";
  context.fillRect(left,top,size,size);
  context.fillStyle = "#000";
  for (let row=0; row<count; row++) {
    for (let col=0; col<count; col++) {
      if (qr.isDark(row,col)) context.fillRect(left+(col+4)*step,top+(row+4)*step,step,step);
    }
  }
  download(canvas.toDataURL("image/png"), passNumber(pass.id) + ".png");
}

export async function downloadPrintSheet(passes: PrintablePass[]) {
  if (!passes.length) return;
  const [{ PDFDocument, PageSizes, rgb }, image] = await Promise.all([
    import("pdf-lib"), fetch("/ticket-background.png"),
  ]);
  if (!image.ok) throw new Error("Could not load the ticket design.");
  const pdf = await PDFDocument.create();
  pdf.setTitle("The Last Soirée | Printable passes");
  const background = await pdf.embedPng(await image.arrayBuffer());
  const eventOverlay = await pdf.embedPng(eventDetails().toDataURL("image/png"));
  const [pageWidth,pageHeight] = PageSizes.A4;
  const rows = ticketsPerSheet;
  // Exact A4: 210 mm wide, four 74.25 mm rows. Independent scaling fills
  // each row with the original artwork; QR remains square and vector sharp.
  const width = pageWidth;
  const height = pageHeight / rows;
  const printScale = width / ticketWidth;
  const verticalScale = height / ticketHeight;
  const pageTop = pageHeight;
  const x = 0;
  for (let i=0; i<passes.length; i+=rows) {
    const page = pdf.addPage(PageSizes.A4);
    const group = passes.slice(i,i+rows);
    for (const [row, pass] of group.entries()) {
      const y = pageTop - (row+1)*height;
      page.drawImage(background,{x,y,width,height});
      page.drawImage(eventOverlay,{x,y,width,height});
      const text = await pdf.embedPng(dynamicText(pass).toDataURL("image/png"));
      page.drawImage(text,{x,y:y+(720-550-168)/scale*verticalScale,width,height:168/scale*verticalScale});

      const qr = makeQr(pass);
      const count = qr.getModuleCount();
      const printedQr = qrSize * printScale;
      const step = printedQr / (count+8);
      const left = x + qrMid * printScale - printedQr/2;
      const bottom = y + 53 * verticalScale;
      page.drawRectangle({x:left,y:bottom,width:printedQr,height:printedQr,color:rgb(1,1,1)});
      for (let j=0; j<count; j++) {
        let start = -1;
        for (let k=0; k<=count; k++) {
          if (k<count && qr.isDark(j,k)) {
            if (start === -1) start = k;
            continue;
          }
          if (start === -1) continue;
          page.drawRectangle({
            x:left+(start+4)*step,y:bottom+printedQr-(j+5)*step,
            width:(k-start)*step+.015,height:step+.015,color:rgb(0,0,0),
          });
          start = -1;
        }
      }


    }
    // Draw seams last so both neighbouring backgrounds stay below the guide.
    // A partial page also gets a guide below its last occupied row.
    for (let row = 1; row <= Math.min(group.length, rows - 1); row++) {
      const seamY = pageHeight - row * height;
      page.drawLine({
        start:{x:0,y:seamY}, end:{x:pageWidth,y:seamY},
        thickness:.6, color:rgb(.68,.64,.58), dashArray:[4,4],
      });
    }
  }
  const bytes = await pdf.save();
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], {type:"application/pdf"}));
  download(url,"The-Last-Soiree-Print-Passes.pdf");
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}


