import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Customization, Participant, WinnerRecord } from '../types';
import { getParticipantName } from './participantHelpers';

interface LoadedImage {
  dataUrl: string;
  width: number;
  height: number;
}

function hexToRgb(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
  if (!hex || typeof hex !== 'string') return fallback;
  const clean = hex.trim().replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return fallback;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function blendWithWhite(rgb: [number, number, number], factor: number): [number, number, number] {
  return [
    Math.round(rgb[0] + (255 - rgb[0]) * factor),
    Math.round(rgb[1] + (255 - rgb[1]) * factor),
    Math.round(rgb[2] + (255 - rgb[2]) * factor),
  ];
}

function isDarkColor(rgb: [number, number, number]): boolean {
  const luminance = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  return luminance < 0.62;
}

/**
 * Safely loads any image URL / DataURL (PNG, JPEG, WebP, SVG) and converts it
 * via offscreen Canvas into a PNG DataURL with natural dimensions for jsPDF.
 */
async function loadImageAsPngDataUrl(src?: string | null): Promise<LoadedImage | null> {
  if (!src || typeof src !== 'string') return null;

  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    const timeout = window.setTimeout(() => resolve(null), 5000);

    img.onload = () => {
      window.clearTimeout(timeout);
      try {
        const w = img.naturalWidth || img.width || 200;
        const h = img.naturalHeight || img.height || 200;
        const maxDim = 600;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const cw = Math.max(1, Math.round(w * scale));
        const ch = Math.max(1, Math.round(h * scale));

        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, cw, ch);
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          width: cw,
          height: ch,
        });
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timeout);
      resolve(null);
    };

    img.src = src;
  });
}

function fitDimensions(
  imgW: number,
  imgH: number,
  maxW: number,
  maxH: number
): { w: number; h: number } {
  const ratio = Math.min(maxW / imgW, maxH / imgH);
  return { w: imgW * ratio, h: imgH * ratio };
}

function formatSpanishDateLong(dateInput: string | Date): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-PE', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatSpanishDateShort(dateInput: string | Date): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatClaimDeadlineSpanish(deadline?: string): string {
  if (!deadline || !deadline.trim()) return '';
  const trimmed = deadline.trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const localDate = new Date(year, month - 1, day);
    if (!Number.isNaN(localDate.getTime())) {
      return localDate.toLocaleDateString('es-PE', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    }
  }
  return trimmed;
}

export interface CorporateMinutesOptions {
  winners: WinnerRecord[];
  customization: Customization;
  tenantName?: string;
  sessionName?: string;
  tableColumns: string[];
  prizeClaimDeadline?: string;
  getUnencryptedParticipant: (winner: WinnerRecord) => Participant;
}

/**
 * Generates an executive, corporate-styled Official Winner Minutes PDF (Acta Oficial de Ganadores)
 * with company logo, KPI summary strip, clean wrapped table, and signature block.
 */
export async function generateCorporateMinutesPdf({
  winners,
  customization,
  tenantName,
  sessionName,
  tableColumns,
  prizeClaimDeadline,
  getUnencryptedParticipant,
}: CorporateMinutesOptions): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 15;

  const primary = hexToRgb(customization.primaryColor, [242, 101, 34]);
  const secondary = hexToRgb(customization.secondaryColor, [255, 194, 61]);
  const primarySoft = blendWithWhite(primary, 0.9);
  const darkInk: [number, number, number] = [38, 30, 25];
  const mutedInk: [number, number, number] = [115, 103, 95];
  const borderSand: [number, number, number] = [232, 223, 216];
  const headerTextIsWhite = isDarkColor(primary);

  const companyLabel = (tenantName || 'Organización Oficial').trim();
  const eventLabel = (sessionName || 'Sorteo Oficial').trim();
  const now = new Date();
  const uniquePrizesCount = new Set(winners.map((w) => w.prize?.id || w.prize?.name)).size;

  const logoImg = await loadImageAsPngDataUrl(customization.logoUrl);

  // --- CORPORATE TOP HEADER BANNER ---
  const headerH = 38;
  doc.setFillColor(primary[0], primary[1], primary[2]);
  doc.rect(0, 0, pageW, headerH, 'F');

  // Subtle secondary accent stripe at bottom of header
  doc.setFillColor(secondary[0], secondary[1], secondary[2]);
  doc.rect(0, headerH, pageW, 2.2, 'F');

  let titleStartX = marginX;

  if (logoImg) {
    // White rounded container so any logo has high contrast on brand background
    const boxW = 28;
    const boxH = 22;
    const boxY = 8;
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(marginX, boxY, boxW, boxH, 3, 3, 'F');

    const fitted = fitDimensions(logoImg.width, logoImg.height, boxW - 4, boxH - 4);
    const imgX = marginX + (boxW - fitted.w) / 2;
    const imgY = boxY + (boxH - fitted.h) / 2;
    doc.addImage(logoImg.dataUrl, 'PNG', imgX, imgY, fitted.w, fitted.h);
    titleStartX = marginX + boxW + 6;
  }

  // Header typography
  doc.setTextColor(headerTextIsWhite ? 255 : 38, headerTextIsWhite ? 255 : 30, headerTextIsWhite ? 255 : 25);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(companyLabel.toUpperCase(), titleStartX, 13.5);

  doc.setFontSize(17.5);
  doc.text('ACTA OFICIAL DE GANADORES', titleStartX, 22);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const maxEventW = pageW - titleStartX - 46;
  const eventLines = doc.splitTextToSize(eventLabel, maxEventW);
  doc.text(eventLines[0] || eventLabel, titleStartX, 29.5);

  // Right date pill inside header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('FECHA DE EMISIÓN', pageW - marginX, 14.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(formatSpanishDateShort(now), pageW - marginX, 20.5, { align: 'right' });
  doc.text(
    now.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }),
    pageW - marginX,
    26,
    { align: 'right' }
  );

  // --- KPI SUMMARY CARDS ---
  const cardTop = headerH + 8;
  const cardGap = 4;
  const cardW = (pageW - marginX * 2 - cardGap * 2) / 3;
  const cardH = 18;

  const kpis = [
    { label: 'TOTAL GANADORES', value: String(winners.length) },
    { label: 'PREMIOS ENTREGADOS', value: String(uniquePrizesCount) },
    { label: 'FECHA DEL EVENTO', value: formatSpanishDateShort(now) },
  ];

  kpis.forEach((kpi, idx) => {
    const cx = marginX + idx * (cardW + cardGap);
    doc.setFillColor(250, 247, 244);
    doc.setDrawColor(borderSand[0], borderSand[1], borderSand[2]);
    doc.setLineWidth(0.35);
    doc.roundedRect(cx, cardTop, cardW, cardH, 2.5, 2.5, 'FD');

    // Left accent bar
    doc.setFillColor(primary[0], primary[1], primary[2]);
    doc.roundedRect(cx, cardTop, 1.8, cardH, 1, 1, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(mutedInk[0], mutedInk[1], mutedInk[2]);
    doc.text(kpi.label, cx + 5.5, cardTop + 6.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(darkInk[0], darkInk[1], darkInk[2]);
    doc.text(kpi.value, cx + 5.5, cardTop + 13.8);
  });

  // --- FORMAL INTRO PARAGRAPH ---
  const introY = cardTop + cardH + 8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(mutedInk[0], mutedInk[1], mutedInk[2]);
  const introText = `Por medio de la presente acta, ${companyLabel} deja constancia oficial de la relación de ganadores correspondientes al evento "${eventLabel}", garantizando la transparencia y conformidad de los resultados obtenidos.`;
  const introLines = doc.splitTextToSize(introText, pageW - marginX * 2);
  doc.text(introLines, marginX, introY);

  // --- CORPORATE WINNERS TABLE (Clean, no technical seed column) ---
  // Limit extra columns to at most 3 so the table always fits cleanly without squishing
  const cleanColumns = tableColumns.slice(0, 4);
  const headRow = ['#', 'Hora', 'Premio', ...cleanColumns];

  const tableData = winners.map((w, index) => {
    const rawP = getUnencryptedParticipant(w);
    const rowData = cleanColumns.map((col) => {
      if (col === 'Participante') {
        return getParticipantName(rawP);
      }
      const val = rawP[col] !== undefined ? rawP[col] : (w.participant[col] || '');
      return String(val || '-');
    });
    const timeStr = new Date(w.date).toLocaleTimeString('es-PE', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return [String(index + 1), timeStr, w.prize.name, ...rowData];
  });

  const tableStartY = introY + introLines.length * 4.5 + 4;

  autoTable(doc, {
    startY: tableStartY,
    margin: { left: marginX, right: marginX, bottom: 24 },
    head: [headRow],
    body: tableData,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.8,
      textColor: darkInk,
      cellPadding: { top: 3.2, right: 3, bottom: 3.2, left: 3 },
      lineColor: borderSand,
      lineWidth: 0.25,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: primary,
      textColor: headerTextIsWhite ? [255, 255, 255] : darkInk,
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'left',
    },
    alternateRowStyles: {
      fillColor: [252, 249, 246],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 18, halign: 'center' },
      2: { fontStyle: 'bold' },
    },
  });

  // --- CONFORMITY & SIGNATURES BLOCK ---
  let finalY = (doc as any).lastAutoTable?.finalY || tableStartY + 20;
  if (finalY + 52 > pageH - 18) {
    doc.addPage();
    finalY = 24;
  }

  const formattedDeadline = formatClaimDeadlineSpanish(prizeClaimDeadline);

  // Soft confirmation box
  const confirmY = finalY + 9;
  doc.setFillColor(primarySoft[0], primarySoft[1], primarySoft[2]);
  doc.setDrawColor(primary[0], primary[1], primary[2]);
  doc.setLineWidth(0.2);
  doc.roundedRect(marginX, confirmY, pageW - marginX * 2, 13, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(darkInk[0], darkInk[1], darkInk[2]);
  doc.text(
    `En señal de conformidad con los resultados registrados, se suscribe la presente acta el ${formatSpanishDateLong(now)}.`,
    marginX + 4,
    confirmY + 7.8
  );

  // Fine-print prize claim deadline note
  let afterConfirmOffset = 33;
  if (formattedDeadline) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.2);
    doc.setTextColor(mutedInk[0], mutedInk[1], mutedInk[2]);
    const deadlineNote = `* Plazo de recojo: Los ganadores tienen fecha límite hasta el ${formattedDeadline} para reclamar y recoger su premio. Pasado dicho plazo, el premio quedará sujeto a las disposiciones de la organización.`;
    const deadlineLines = doc.splitTextToSize(deadlineNote, pageW - marginX * 2);
    doc.text(deadlineLines, marginX + 1, confirmY + 18.2);
    afterConfirmOffset = 33 + Math.max(4, deadlineLines.length * 3.4);
  }

  // Dual corporate signature lines
  const sigY = confirmY + afterConfirmOffset;
  const sigLineW = 66;
  const leftSigCenter = marginX + 38;
  const rightSigCenter = pageW - marginX - 38;

  doc.setDrawColor(160, 150, 142);
  doc.setLineWidth(0.4);
  doc.line(leftSigCenter - sigLineW / 2, sigY, leftSigCenter + sigLineW / 2, sigY);
  doc.line(rightSigCenter - sigLineW / 2, sigY, rightSigCenter + sigLineW / 2, sigY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(darkInk[0], darkInk[1], darkInk[2]);
  doc.text('Organizador / Responsable', leftSigCenter, sigY + 5, { align: 'center' });
  doc.text('Verificación / Testigo', rightSigCenter, sigY + 5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(mutedInk[0], mutedInk[1], mutedInk[2]);
  doc.text(companyLabel, leftSigCenter, sigY + 9.5, { align: 'center' });
  doc.text('Nombre, DNI y Firma', rightSigCenter, sigY + 9.5, { align: 'center' });

  // --- PAGE FOOTERS ---
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(borderSand[0], borderSand[1], borderSand[2]);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageH - 13, pageW - marginX, pageH - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(mutedInk[0], mutedInk[1], mutedInk[2]);
    doc.text(`${companyLabel} · Acta Oficial de Sorteo`, marginX, pageH - 8.5);
    doc.text(`Página ${i} de ${totalPages}`, pageW - marginX, pageH - 8.5, { align: 'right' });
  }

  const safeSlug = companyLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) || 'sorteo';
  doc.save(`acta-oficial-${safeSlug}-${Date.now()}.pdf`);
}

export interface CorporateCertificateOptions {
  winner: WinnerRecord;
  customization: Customization;
  tenantName?: string;
  sessionName?: string;
  prizeImageUrl?: string | null;
  prizeClaimDeadline?: string;
  getUnencryptedParticipant: (winner: WinnerRecord) => Participant;
}

/**
 * Generates a modern corporate Winner Certificate PDF (A4 Landscape)
 * featuring the company logo, clean executive layout, optional prize image,
 * and zero unnecessary technical text (no seed / attempt / generic app branding).
 */
async function buildCorporateCertificatePdfDoc({
  winner,
  customization,
  tenantName,
  sessionName,
  prizeImageUrl,
  prizeClaimDeadline,
  getUnencryptedParticipant,
}: CorporateCertificateOptions): Promise<{ doc: jsPDF; fileName: string }> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = doc.internal.pageSize.getWidth(); // 297
  const pageH = doc.internal.pageSize.getHeight(); // 210
  const centerX = pageW / 2;

  const primary = hexToRgb(customization.primaryColor, [242, 101, 34]);
  const secondary = hexToRgb(customization.secondaryColor, [255, 194, 61]);
  const primaryTint = blendWithWhite(primary, 0.92);
  const darkInk: [number, number, number] = [38, 30, 25];
  const mutedInk: [number, number, number] = [115, 103, 95];

  const companyLabel = (tenantName || '').trim();
  const eventLabel = (sessionName || '').trim();
  const rawP = getUnencryptedParticipant(winner);
  const winnerName = String(getParticipantName(rawP) || 'Participante').trim();
  const prizeName = String(winner.prize?.name || 'Premio').trim();
  const effectivePrizeImg = prizeImageUrl || winner.prize?.imageUrl || null;

  const [logoImg, prizeImg] = await Promise.all([
    loadImageAsPngDataUrl(customization.logoUrl),
    loadImageAsPngDataUrl(effectivePrizeImg),
  ]);

  // --- OUTER WARM CREAM MAT ---
  doc.setFillColor(253, 249, 245);
  doc.rect(0, 0, pageW, pageH, 'F');

  // --- INNER PURE WHITE CARD ---
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(11, 11, pageW - 22, pageH - 22, 4, 4, 'F');

  // --- DOUBLE EXECUTIVE FRAME ---
  doc.setDrawColor(primary[0], primary[1], primary[2]);
  doc.setLineWidth(1.4);
  doc.roundedRect(11, 11, pageW - 22, pageH - 22, 4, 4, 'S');

  doc.setDrawColor(secondary[0], secondary[1], secondary[2]);
  doc.setLineWidth(0.5);
  doc.roundedRect(15.5, 15.5, pageW - 31, pageH - 31, 2.5, 2.5, 'S');

  // Top & Bottom subtle brand ribbons inside frame
  doc.setFillColor(primary[0], primary[1], primary[2]);
  doc.rect(15.5, 15.5, pageW - 31, 3.2, 'F');
  doc.setFillColor(secondary[0], secondary[1], secondary[2]);
  doc.rect(15.5, pageH - 17.5, pageW - 31, 2, 'F');

  // Geometric Corner Accents
  const cornerSize = 10;
  doc.setFillColor(primary[0], primary[1], primary[2]);
  doc.triangle(15.5, 18.7, 15.5 + cornerSize, 18.7, 15.5, 18.7 + cornerSize, 'F');
  doc.triangle(pageW - 15.5, 18.7, pageW - 15.5 - cornerSize, 18.7, pageW - 15.5, 18.7 + cornerSize, 'F');

  // --- TOP COMPANY LOGO & BRAND NAME ---
  let cursorY = 27;

  if (logoImg) {
    const fitted = fitDimensions(logoImg.width, logoImg.height, 44, 20);
    doc.addImage(logoImg.dataUrl, 'PNG', centerX - fitted.w / 2, cursorY, fitted.w, fitted.h);
    cursorY += fitted.h + 5;
  }

  if (companyLabel) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(logoImg ? 10.5 : 14);
    doc.setTextColor(mutedInk[0], mutedInk[1], mutedInk[2]);
    doc.text(companyLabel.toUpperCase(), centerX, cursorY + 2, { align: 'center' });
    cursorY += logoImg ? 9 : 11;
  } else if (!logoImg) {
    cursorY += 8;
  }

  // --- CERTIFICATE TITLE ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(28);
  doc.setTextColor(primary[0], primary[1], primary[2]);
  doc.text('CERTIFICADO DE GANADOR', centerX, cursorY + 8, { align: 'center' });

  // Elegant center divider line
  const dividerY = cursorY + 13;
  doc.setDrawColor(secondary[0], secondary[1], secondary[2]);
  doc.setLineWidth(0.9);
  doc.line(centerX - 38, dividerY, centerX + 38, dividerY);

  // --- RECIPIENT SECTION ---
  const introY = dividerY + 10;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(mutedInk[0], mutedInk[1], mutedInk[2]);
  doc.text('Se otorga el presente reconocimiento a:', centerX, introY, { align: 'center' });

  // Auto-fit winner name so long names never overflow
  let nameFontSize = 30;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(nameFontSize);
  const maxNameWidth = pageW - 64;
  while (doc.getTextWidth(winnerName) > maxNameWidth && nameFontSize > 18) {
    nameFontSize -= 1.5;
    doc.setFontSize(nameFontSize);
  }
  const nameLines = doc.splitTextToSize(winnerName, maxNameWidth);
  const nameY = introY + 14;
  doc.setTextColor(darkInk[0], darkInk[1], darkInk[2]);
  doc.text(nameLines.slice(0, 2), centerX, nameY, { align: 'center' });

  const afterNameY = nameY + (nameLines.length > 1 ? 15 : 8);
  doc.setDrawColor(232, 223, 216);
  doc.setLineWidth(0.4);
  doc.line(centerX - 72, afterNameY, centerX + 72, afterNameY);

  // --- PRIZE HIGHLIGHT CARD ---
  const prizeBoxW = 196;
  const prizeBoxH = 29;
  const prizeBoxX = centerX - prizeBoxW / 2;
  const prizeBoxY = afterNameY + 8;

  doc.setFillColor(primaryTint[0], primaryTint[1], primaryTint[2]);
  doc.setDrawColor(primary[0], primary[1], primary[2]);
  doc.setLineWidth(0.35);
  doc.roundedRect(prizeBoxX, prizeBoxY, prizeBoxW, prizeBoxH, 3.5, 3.5, 'FD');

  // Left brand bar inside prize card
  doc.setFillColor(primary[0], primary[1], primary[2]);
  doc.roundedRect(prizeBoxX, prizeBoxY, 3, prizeBoxH, 1.5, 1.5, 'F');

  let prizeTextCenterX = centerX;
  let prizeMaxTextW = prizeBoxW - 18;

  if (prizeImg) {
    const thumbSize = 21;
    const thumbX = prizeBoxX + 8;
    const thumbY = prizeBoxY + (prizeBoxH - thumbSize) / 2;
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(thumbX, thumbY, thumbSize, thumbSize, 2.5, 2.5, 'F');
    const fittedPrize = fitDimensions(prizeImg.width, prizeImg.height, thumbSize - 2, thumbSize - 2);
    doc.addImage(
      prizeImg.dataUrl,
      'PNG',
      thumbX + (thumbSize - fittedPrize.w) / 2,
      thumbY + (thumbSize - fittedPrize.h) / 2,
      fittedPrize.w,
      fittedPrize.h
    );
    prizeTextCenterX = centerX + 10;
    prizeMaxTextW = prizeBoxW - 44;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(mutedInk[0], mutedInk[1], mutedInk[2]);
  doc.text('PREMIO OBTENIDO', prizeTextCenterX, prizeBoxY + 9.5, { align: 'center' });

  let prizeFontSize = 19;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(prizeFontSize);
  while (doc.getTextWidth(prizeName) > prizeMaxTextW && prizeFontSize > 12) {
    prizeFontSize -= 1;
    doc.setFontSize(prizeFontSize);
  }
  const prizeLines = doc.splitTextToSize(prizeName, prizeMaxTextW);
  doc.setTextColor(primary[0], primary[1], primary[2]);
  doc.text(prizeLines[0] || prizeName, prizeTextCenterX, prizeBoxY + 20.5, { align: 'center' });

  // --- CLEAN EXECUTIVE FOOTER (Date & Organization Signature) ---
  const footerLineY = pageH - 36;
  const leftAnchorX = 68;
  const rightAnchorX = pageW - 68;

  // Left: Date & Event
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(darkInk[0], darkInk[1], darkInk[2]);
  doc.text(formatSpanishDateLong(winner.date), leftAnchorX, footerLineY - 1.5, { align: 'center' });

  doc.setDrawColor(195, 185, 178);
  doc.setLineWidth(0.35);
  doc.line(leftAnchorX - 36, footerLineY + 1.5, leftAnchorX + 36, footerLineY + 1.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(mutedInk[0], mutedInk[1], mutedInk[2]);
  doc.text(eventLabel ? eventLabel.slice(0, 42) : 'Fecha del Sorteo', leftAnchorX, footerLineY + 6.5, {
    align: 'center',
  });

  // Right: Company Signature
  doc.setDrawColor(195, 185, 178);
  doc.setLineWidth(0.35);
  doc.line(rightAnchorX - 36, footerLineY + 1.5, rightAnchorX + 36, footerLineY + 1.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(darkInk[0], darkInk[1], darkInk[2]);
  doc.text(companyLabel || 'Organización Oficial', rightAnchorX, footerLineY + 6.5, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(mutedInk[0], mutedInk[1], mutedInk[2]);
  doc.text('Firma y Sello Oficial', rightAnchorX, footerLineY + 10.8, { align: 'center' });

  const formattedDeadline = formatClaimDeadlineSpanish(prizeClaimDeadline);
  if (formattedDeadline) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.2);
    doc.setTextColor(mutedInk[0], mutedInk[1], mutedInk[2]);
    doc.text(
      `* Plazo límite para recoger el premio: hasta el ${formattedDeadline}.`,
      centerX,
      pageH - 20.5,
      { align: 'center' }
    );
  }

  const safeWinnerSlug = winnerName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28) || 'ganador';

  const fileName = `certificado-${safeWinnerSlug}-${Date.now()}.pdf`;
  return { doc, fileName };
}

export async function generateCorporateCertificatePdf(
  options: CorporateCertificateOptions
): Promise<void> {
  const { doc, fileName } = await buildCorporateCertificatePdfDoc(options);
  doc.save(fileName);
}

export async function generateCorporateCertificatePdfBlob(
  options: CorporateCertificateOptions
): Promise<{ blob: Blob; fileName: string }> {
  const { doc, fileName } = await buildCorporateCertificatePdfDoc(options);
  const blob = doc.output('blob');
  return { blob, fileName };
}

function rgbStr(rgb: [number, number, number]): string {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    const timeout = window.setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      window.clearTimeout(timeout);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timeout);
      resolve(null);
    };
    img.src = src;
  });
}

/**
 * Renders the corporate Winner Certificate as a crisp 1754x1240 PNG image
 * ideal for instant WhatsApp sharing and mobile preview.
 */
export async function generateCorporateCertificateImage({
  winner,
  customization,
  tenantName,
  sessionName,
  prizeImageUrl,
  prizeClaimDeadline,
  getUnencryptedParticipant,
}: CorporateCertificateOptions): Promise<{ dataUrl: string; blob: Blob; fileName: string }> {
  const W = 1754;
  const H = 1240;
  const cx = W / 2;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo para la imagen.');
  }

  const primary = hexToRgb(customization.primaryColor, [242, 101, 34]);
  const secondary = hexToRgb(customization.secondaryColor, [255, 194, 61]);
  const primaryTint = blendWithWhite(primary, 0.92);
  const darkInk: [number, number, number] = [38, 30, 25];
  const mutedInk: [number, number, number] = [115, 103, 95];

  const companyLabel = (tenantName || '').trim();
  const eventLabel = (sessionName || '').trim();
  const rawP = getUnencryptedParticipant(winner);
  const winnerName = String(getParticipantName(rawP) || 'Participante').trim();
  const prizeName = String(winner.prize?.name || 'Premio').trim();
  const effectivePrizeImg = prizeImageUrl || winner.prize?.imageUrl || null;

  const [logoLoaded, prizeLoaded] = await Promise.all([
    loadImageAsPngDataUrl(customization.logoUrl),
    loadImageAsPngDataUrl(effectivePrizeImg),
  ]);
  const [logoEl, prizeEl] = await Promise.all([
    logoLoaded ? loadHtmlImage(logoLoaded.dataUrl) : Promise.resolve(null),
    prizeLoaded ? loadHtmlImage(prizeLoaded.dataUrl) : Promise.resolve(null),
  ]);

  // Warm cream mat
  ctx.fillStyle = '#FDF9F5';
  ctx.fillRect(0, 0, W, H);

  // Inner pure white card
  const pad = 65;
  drawRoundedRectPath(ctx, pad, pad, W - pad * 2, H - pad * 2, 26);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = rgbStr(primary);
  ctx.stroke();

  // Inner subtle secondary frame
  const pad2 = 92;
  drawRoundedRectPath(ctx, pad2, pad2, W - pad2 * 2, H - pad2 * 2, 16);
  ctx.lineWidth = 3;
  ctx.strokeStyle = rgbStr(secondary);
  ctx.stroke();

  // Top & Bottom brand ribbons inside frame
  ctx.fillStyle = rgbStr(primary);
  ctx.fillRect(pad2, pad2, W - pad2 * 2, 18);
  ctx.fillStyle = rgbStr(secondary);
  ctx.fillRect(pad2, H - pad2 - 12, W - pad2 * 2, 12);

  // Geometric corner triangles
  const corner = 58;
  ctx.fillStyle = rgbStr(primary);
  ctx.beginPath();
  ctx.moveTo(pad2, pad2 + 18);
  ctx.lineTo(pad2 + corner, pad2 + 18);
  ctx.lineTo(pad2, pad2 + 18 + corner);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(W - pad2, pad2 + 18);
  ctx.lineTo(W - pad2 - corner, pad2 + 18);
  ctx.lineTo(W - pad2, pad2 + 18 + corner);
  ctx.closePath();
  ctx.fill();

  const fontStack = "'Plus Jakarta Sans', 'Segoe UI', system-ui, -apple-system, sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  let cursorY = 165;

  if (logoEl && logoLoaded) {
    const fitted = fitDimensions(logoLoaded.width, logoLoaded.height, 260, 120);
    ctx.drawImage(logoEl, cx - fitted.w / 2, cursorY, fitted.w, fitted.h);
    cursorY += fitted.h + 36;
  }

  if (companyLabel) {
    ctx.font = `800 ${logoEl ? 28 : 38}px ${fontStack}`;
    ctx.fillStyle = rgbStr(mutedInk);
    ctx.fillText(companyLabel.toUpperCase(), cx, cursorY);
    cursorY += logoEl ? 54 : 66;
  } else if (!logoEl) {
    cursorY += 48;
  }

  // Title
  ctx.font = `900 72px ${fontStack}`;
  ctx.fillStyle = rgbStr(primary);
  ctx.fillText('CERTIFICADO DE GANADOR', cx, cursorY + 24);

  // Divider
  const dividerY = cursorY + 72;
  ctx.strokeStyle = rgbStr(secondary);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx - 220, dividerY);
  ctx.lineTo(cx + 220, dividerY);
  ctx.stroke();

  // Intro
  const introY = dividerY + 62;
  ctx.font = `500 32px ${fontStack}`;
  ctx.fillStyle = rgbStr(mutedInk);
  ctx.fillText('Se otorga el presente reconocimiento a:', cx, introY);

  // Winner name (auto-fit)
  let namePx = 80;
  const maxNameW = W - 360;
  ctx.font = `900 ${namePx}px ${fontStack}`;
  while (ctx.measureText(winnerName).width > maxNameW && namePx > 42) {
    namePx -= 3;
    ctx.font = `900 ${namePx}px ${fontStack}`;
  }
  const nameY = introY + 86;
  ctx.fillStyle = rgbStr(darkInk);
  ctx.fillText(winnerName, cx, nameY);

  // Subtle line under name
  const underNameY = nameY + 56;
  ctx.strokeStyle = '#E8DFD8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - 420, underNameY);
  ctx.lineTo(cx + 420, underNameY);
  ctx.stroke();

  // Prize highlight card
  const boxW = 1160;
  const boxH = 180;
  const boxX = cx - boxW / 2;
  const boxY = underNameY + 42;

  drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, 22);
  ctx.fillStyle = rgbStr(primaryTint);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = rgbStr(primary);
  ctx.stroke();

  // Left accent bar inside prize card
  drawRoundedRectPath(ctx, boxX, boxY, 18, boxH, 10);
  ctx.fillStyle = rgbStr(primary);
  ctx.fill();

  let prizeTextCenterX = cx;
  let prizeMaxW = boxW - 110;

  if (prizeEl && prizeLoaded) {
    const thumbSize = 132;
    const thumbX = boxX + 46;
    const thumbY = boxY + (boxH - thumbSize) / 2;
    drawRoundedRectPath(ctx, thumbX, thumbY, thumbSize, thumbSize, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    const fittedPrize = fitDimensions(prizeLoaded.width, prizeLoaded.height, thumbSize - 12, thumbSize - 12);
    ctx.drawImage(
      prizeEl,
      thumbX + (thumbSize - fittedPrize.w) / 2,
      thumbY + (thumbSize - fittedPrize.h) / 2,
      fittedPrize.w,
      fittedPrize.h
    );
    prizeTextCenterX = cx + 60;
    prizeMaxW = boxW - 260;
  }

  ctx.font = `800 24px ${fontStack}`;
  ctx.fillStyle = rgbStr(mutedInk);
  ctx.fillText('PREMIO OBTENIDO', prizeTextCenterX, boxY + 54);

  let prizePx = 54;
  ctx.font = `900 ${prizePx}px ${fontStack}`;
  while (ctx.measureText(prizeName).width > prizeMaxW && prizePx > 30) {
    prizePx -= 2;
    ctx.font = `900 ${prizePx}px ${fontStack}`;
  }
  ctx.fillStyle = rgbStr(primary);
  ctx.fillText(prizeName, prizeTextCenterX, boxY + 120);

  // Footer: Date & Organization Signature
  const footerY = H - 210;
  const leftX = 410;
  const rightX = W - 410;

  ctx.font = `700 28px ${fontStack}`;
  ctx.fillStyle = rgbStr(darkInk);
  ctx.fillText(formatSpanishDateLong(winner.date), leftX, footerY - 12);

  ctx.strokeStyle = '#C3B9B2';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leftX - 210, footerY + 14);
  ctx.lineTo(leftX + 210, footerY + 14);
  ctx.stroke();

  ctx.font = `500 24px ${fontStack}`;
  ctx.fillStyle = rgbStr(mutedInk);
  ctx.fillText(eventLabel ? eventLabel.slice(0, 42) : 'Fecha del Sorteo', leftX, footerY + 46);

  ctx.beginPath();
  ctx.moveTo(rightX - 210, footerY + 14);
  ctx.lineTo(rightX + 210, footerY + 14);
  ctx.stroke();

  ctx.font = `700 27px ${fontStack}`;
  ctx.fillStyle = rgbStr(darkInk);
  ctx.fillText(companyLabel || 'Organización Oficial', rightX, footerY + 46);

  ctx.font = `500 22px ${fontStack}`;
  ctx.fillStyle = rgbStr(mutedInk);
  ctx.fillText('Firma y Sello Oficial', rightX, footerY + 76);

  const formattedDeadline = formatClaimDeadlineSpanish(prizeClaimDeadline);
  if (formattedDeadline) {
    ctx.font = `italic 500 21px ${fontStack}`;
    ctx.fillStyle = rgbStr(mutedInk);
    ctx.fillText(
      `* Plazo límite para recoger el premio: hasta el ${formattedDeadline}.`,
      cx,
      H - pad2 - 34
    );
  }

  const dataUrl = canvas.toDataURL('image/png');
  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('No se pudo exportar la imagen PNG.'));
    }, 'image/png');
  });

  const safeWinnerSlug = winnerName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28) || 'ganador';

  return {
    dataUrl,
    blob,
    fileName: `certificado-${safeWinnerSlug}-${Date.now()}.png`,
  };
}
