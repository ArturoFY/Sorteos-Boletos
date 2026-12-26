import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { Ticket, TicketConfig } from '../types/ticket';

export const CANVAS_WIDTH = 1800;
export const CANVAS_HEIGHT = 600;

// Cached logo image
let cachedLogoImg: HTMLImageElement | null = null;
let cachedLogoSrc: string | null = null;

function loadLogoImage(preferredSrc?: string | null): Promise<HTMLImageElement | null> {
  const targetSrc = preferredSrc || '/logo.jpeg';

  if (cachedLogoImg && cachedLogoImg.complete && cachedLogoSrc === targetSrc) {
    return Promise.resolve(cachedLogoImg);
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = targetSrc;
    img.onload = () => {
      cachedLogoImg = img;
      cachedLogoSrc = targetSrc;
      resolve(img);
    };
    img.onerror = () => {
      const fallback = new Image();
      fallback.crossOrigin = 'anonymous';
      fallback.src = '/logo_vida_c.svg';
      fallback.onload = () => {
        cachedLogoImg = fallback;
        cachedLogoSrc = '/logo_vida_c.svg';
        resolve(fallback);
      };
      fallback.onerror = () => {
        resolve(null);
      };
    };
  });
}

/**
 * Draws a 4-pointed golden sparkle star with center glow
 */
function drawSparkleStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rotation = 0,
  isLight = false
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);

  // Center radial glow
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 0.7);
  glow.addColorStop(0, isLight ? 'rgba(255, 183, 0, 0.9)' : 'rgba(255, 248, 220, 0.9)');
  glow.addColorStop(0.3, isLight ? 'rgba(245, 158, 11, 0.6)' : 'rgba(235, 195, 95, 0.6)');
  glow.addColorStop(1, 'rgba(255, 183, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.7, 0, Math.PI * 2);
  ctx.fill();

  // 4 pointed rays
  const grad = ctx.createLinearGradient(-size, -size, size, size);
  grad.addColorStop(0, '#ffcf52');
  grad.addColorStop(0.5, '#ffb700');
  grad.addColorStop(1, '#d97706');
  ctx.fillStyle = grad;

  ctx.beginPath();
  const points = 4;
  const innerSize = size * 0.12;

  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? size : innerSize;
    const angle = (i * Math.PI) / points;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/**
 * Draws the official Vida C Plus logo (from logo.jpeg / image asset)
 */
function drawOfficialLogo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  logoImg: HTMLImageElement | null
) {
  ctx.save();
  ctx.translate(cx, cy);

  // Solid white circular interior
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.96, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
    const size = radius * 2.15;
    ctx.save();
    // Clip cleanly to circular shape so any square corners are hidden
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logoImg, -size / 2, -size / 2, size, size);
    ctx.restore();
    ctx.restore();
    return;
  }

  // High-res vector fallback
  ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;

  const rimGrad = ctx.createLinearGradient(-radius, -radius, radius, radius);
  rimGrad.addColorStop(0, '#ffd875');
  rimGrad.addColorStop(0.3, '#ffb700');
  rimGrad.addColorStop(0.6, '#b45309');
  rimGrad.addColorStop(0.85, '#fef08a');
  rimGrad.addColorStop(1, '#92400e');

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.lineWidth = radius * 0.18;
  ctx.strokeStyle = rimGrad;
  ctx.stroke();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;

  // Center Orange Fruit
  const orangeRadius = radius * 0.32;
  const fruitGrad = ctx.createRadialGradient(-orangeRadius * 0.3, -orangeRadius * 0.3, 0, 0, 0, orangeRadius);
  fruitGrad.addColorStop(0, '#ffb833');
  fruitGrad.addColorStop(0.5, '#ff7700');
  fruitGrad.addColorStop(1, '#c84400');

  // Green Leaf
  ctx.beginPath();
  ctx.ellipse(orangeRadius * 0.25, -orangeRadius * 0.8, orangeRadius * 0.45, orangeRadius * 0.2, Math.PI / 4, 0, Math.PI * 2);
  ctx.fillStyle = '#38a169';
  ctx.fill();

  // Orange circle
  ctx.beginPath();
  ctx.arc(0, 0, orangeRadius, 0, Math.PI * 2);
  ctx.fillStyle = fruitGrad;
  ctx.fill();

  // Typography
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = Math.max(12, Math.round(radius * 0.34));
  ctx.font = `900 ${fontSize}px 'Playfair Display', Georgia, serif`;

  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeText('Vida', -radius * 0.52, 0);
  ctx.fillStyle = '#222222';
  ctx.fillText('Vida', -radius * 0.52, 0);

  ctx.fillStyle = '#ffffff';
  ctx.fillText('C', 0, 0);

  ctx.strokeStyle = '#ffffff';
  ctx.strokeText('Plus', radius * 0.52, 0);
  ctx.fillStyle = '#222222';
  ctx.fillText('Plus', radius * 0.52, 0);

  ctx.restore();
}

/**
 * Draws metallic gold foil brush streaks
 */
function drawGoldFoilStrokes(ctx: CanvasRenderingContext2D, isLight = false) {
  ctx.save();

  // Stroke 1: Top Left
  const foilGrad1 = ctx.createLinearGradient(0, 0, 260, 260);
  if (isLight) {
    foilGrad1.addColorStop(0, 'rgba(255, 216, 117, 0.7)');
    foilGrad1.addColorStop(0.3, 'rgba(255, 183, 0, 0.55)');
    foilGrad1.addColorStop(0.7, 'rgba(217, 119, 6, 0.4)');
    foilGrad1.addColorStop(1, 'rgba(255, 183, 0, 0)');
  } else {
    foilGrad1.addColorStop(0, 'rgba(255, 235, 170, 0.85)');
    foilGrad1.addColorStop(0.2, 'rgba(212, 175, 55, 0.7)');
    foilGrad1.addColorStop(0.5, 'rgba(166, 124, 30, 0.5)');
    foilGrad1.addColorStop(0.8, 'rgba(251, 245, 183, 0.6)');
    foilGrad1.addColorStop(1, 'rgba(140, 95, 18, 0)');
  }

  ctx.fillStyle = foilGrad1;
  ctx.beginPath();
  ctx.moveTo(30, 30);
  ctx.bezierCurveTo(90, 50, 150, 140, 170, 240);
  ctx.bezierCurveTo(150, 270, 130, 260, 100, 210);
  ctx.bezierCurveTo(70, 140, 45, 80, 25, 60);
  ctx.closePath();
  ctx.fill();

  // Stroke 2: Diagonal Brush Top-Right of Left Section
  const foilGrad2 = ctx.createLinearGradient(960, 40, 1140, 260);
  if (isLight) {
    foilGrad2.addColorStop(0, 'rgba(255, 216, 117, 0.7)');
    foilGrad2.addColorStop(0.4, 'rgba(255, 183, 0, 0.5)');
    foilGrad2.addColorStop(1, 'rgba(255, 183, 0, 0)');
  } else {
    foilGrad2.addColorStop(0, 'rgba(251, 245, 183, 0.85)');
    foilGrad2.addColorStop(0.3, 'rgba(212, 175, 55, 0.7)');
    foilGrad2.addColorStop(0.7, 'rgba(166, 124, 30, 0.6)');
    foilGrad2.addColorStop(1, 'rgba(212, 175, 55, 0.1)');
  }

  ctx.fillStyle = foilGrad2;
  ctx.beginPath();
  ctx.moveTo(1110, 30);
  ctx.lineTo(1135, 50);
  ctx.bezierCurveTo(1080, 120, 1020, 200, 960, 240);
  ctx.lineTo(950, 220);
  ctx.bezierCurveTo(1010, 170, 1060, 100, 1110, 30);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/**
 * Main Ticket Canvas Renderer
 * Supports both:
 * - 'original': (Default priorizado) The authentic black & gold luxury ticket
 * - 'light': (Estilo Claro Nuevo) Warm ivory/white background with #ffb700 gold accents
 */
export async function renderTicketToCanvas(
  canvas: HTMLCanvasElement,
  ticket: Ticket,
  config: TicketConfig,
  customImgElement?: HTMLImageElement | null
): Promise<void> {
  const isLight = config.ticketVariant === 'light';

  // Offscreen canvas prevents transparent flashes / flickering during updates
  const offscreen = document.createElement('canvas');
  offscreen.width = CANVAS_WIDTH;
  offscreen.height = CANVAS_HEIGHT;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return;

  const logoImg = await loadLogoImage(config.customLogoUrl);

  // Custom background override mode (if enabled)
  if (config.useCustomBackground && (customImgElement || config.customBackgroundImage)) {
    let img = customImgElement;
    if (!img && config.customBackgroundImage) {
      img = new Image();
      img.src = config.customBackgroundImage;
      await new Promise((resolve) => {
        img!.onload = resolve;
        img!.onerror = resolve;
      });
    }

    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      const offsets = config.overlayOffsets;

      // 1. Number
      const numX = (offsets.number.x / 100) * CANVAS_WIDTH;
      const numY = (offsets.number.y / 100) * CANVAS_HEIGHT;
      ctx.save();
      ctx.font = `bold ${offsets.number.fontSize || 38}px 'Playfair Display', 'Cinzel', serif`;
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 6;
      ctx.textAlign = 'center';
      ctx.fillText(`${config.numberPrefix}${ticket.formattedNumber}`, numX, numY);
      ctx.restore();

      // 2. Nombre
      const nomX = (offsets.nombre.x / 100) * CANVAS_WIDTH;
      const nomY = (offsets.nombre.y / 100) * CANVAS_HEIGHT;
      ctx.save();
      ctx.font = `600 ${offsets.nombre.fontSize || 24}px 'Plus Jakarta Sans', Arial, sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 4;
      ctx.textAlign = 'left';
      ctx.fillText(ticket.nombre || ' ', nomX, nomY);
      ctx.restore();

      // 3. Teléfono
      const telX = (offsets.telefono.x / 100) * CANVAS_WIDTH;
      const telY = (offsets.telefono.y / 100) * CANVAS_HEIGHT;
      ctx.save();
      ctx.font = `600 ${offsets.telefono.fontSize || 24}px 'Plus Jakarta Sans', Arial, sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 4;
      ctx.textAlign = 'left';
      ctx.fillText(ticket.telefono ? `${ticket.countryCode ? ticket.countryCode + ' ' : ''}${ticket.telefono}` : ' ', telX, telY);
      ctx.restore();

      // Copy to visible canvas
      if (canvas.width !== CANVAS_WIDTH) canvas.width = CANVAS_WIDTH;
      if (canvas.height !== CANVAS_HEIGHT) canvas.height = CANVAS_HEIGHT;
      const visibleCtx = canvas.getContext('2d');
      if (visibleCtx) {
        visibleCtx.drawImage(offscreen, 0, 0);
      }
      return;
    }
  }

  // --- RENDERING TICKET (ORIGINAL OR LIGHT STYLE) ---

  // 1. Base Canvas Background
  ctx.fillStyle = isLight ? '#fbf8f2' : '#0a0a0a';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // 2. Outer Frame Border in Warm Gold #ffb700
  const outerBorderWidth = 14;
  ctx.fillStyle = isLight ? '#ffb700' : '#d5b26f';
  ctx.fillRect(0, 0, CANVAS_WIDTH, outerBorderWidth);
  ctx.fillRect(0, CANVAS_HEIGHT - outerBorderWidth, CANVAS_WIDTH, outerBorderWidth);
  ctx.fillRect(0, 0, outerBorderWidth, CANVAS_HEIGHT);
  ctx.fillRect(CANVAS_WIDTH - outerBorderWidth, 0, outerBorderWidth, CANVAS_HEIGHT);

  // Inner background area
  const innerX = outerBorderWidth;
  const innerY = outerBorderWidth;
  const innerW = CANVAS_WIDTH - outerBorderWidth * 2;
  const innerH = CANVAS_HEIGHT - outerBorderWidth * 2;

  const bgGrad = ctx.createLinearGradient(innerX, innerY, innerX + innerW, innerY + innerH);
  if (isLight) {
    bgGrad.addColorStop(0, '#ffffff');
    bgGrad.addColorStop(0.3, '#fefbf3');
    bgGrad.addColorStop(0.7, '#fffdf9');
    bgGrad.addColorStop(1, '#fef6e5');
  } else {
    bgGrad.addColorStop(0, '#060606');
    bgGrad.addColorStop(0.4, '#0d0d0d');
    bgGrad.addColorStop(0.7, '#070707');
    bgGrad.addColorStop(1, '#0b0a08');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(innerX, innerY, innerW, innerH);

  // 3. Artistic Gold Foil Brush Accents
  drawGoldFoilStrokes(ctx, isLight);

  // 4. Sparkling 4-Point Stars
  drawSparkleStar(ctx, 160, 130, 26, 0.1, isLight);
  drawSparkleStar(ctx, 240, 190, 20, 0.3, isLight);
  drawSparkleStar(ctx, 175, 275, 24, 0.05, isLight);

  drawSparkleStar(ctx, 1020, 140, 25, 0.2, isLight);
  drawSparkleStar(ctx, 920, 205, 22, -0.1, isLight);
  drawSparkleStar(ctx, 1000, 275, 24, 0.15, isLight);

  // 5. Central Headers
  const mainCenterX = 560;

  // "SORTEO ANUAL"
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = isLight ? '#78350f' : '#f8f9fa';
  ctx.font = "800 28px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.letterSpacing = '4px';
  ctx.fillText(config.eventTitle || 'SORTEO ANUAL', mainCenterX, 95);
  ctx.restore();

  // "VIDA C PLUS"
  ctx.save();
  ctx.textAlign = 'center';
  if (isLight) {
    const titleGrad = ctx.createLinearGradient(mainCenterX - 200, 168, mainCenterX + 200, 168);
    titleGrad.addColorStop(0, '#b45309');
    titleGrad.addColorStop(0.5, '#d97706');
    titleGrad.addColorStop(1, '#92400e');
    ctx.fillStyle = titleGrad;
    ctx.shadowColor = 'rgba(255, 183, 0, 0.35)';
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(212, 175, 55, 0.4)';
  }
  ctx.font = "900 64px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.shadowBlur = 15;
  ctx.letterSpacing = '2px';
  ctx.fillText(config.companyName || 'VIDA C PLUS', mainCenterX, 168);
  ctx.restore();

  // 6. Central Gold Emblem Medal (Using official logo.jpeg)
  drawOfficialLogo(ctx, mainCenterX, 258, 62, logoImg);

  // 7. Prizes Section (3 Columns)
  const prizesY = 365;
  const col1X = 290;
  const col2X = 560;
  const col3X = 830;

  const drawPrizeBlock = (x: number, title: string, desc: string, isCenter = false) => {
    ctx.save();
    ctx.textAlign = 'center';

    const goldGrad = ctx.createLinearGradient(x - 80, prizesY, x + 80, prizesY);
    goldGrad.addColorStop(0, '#f59e0b');
    goldGrad.addColorStop(0.5, '#ffb700');
    goldGrad.addColorStop(1, '#b45309');

    ctx.fillStyle = goldGrad;
    ctx.font = "800 20px 'Plus Jakarta Sans', sans-serif";
    ctx.letterSpacing = '1px';
    ctx.fillText(title, x, prizesY);

    ctx.fillStyle = isLight ? '#1f2937' : '#e2e8f0';
    ctx.font = "600 17px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(desc, x, prizesY + 32);

    if (isCenter) {
      ctx.strokeStyle = isLight ? 'rgba(217, 119, 6, 0.3)' : 'rgba(212, 175, 55, 0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(col1X + 135, prizesY - 5);
      ctx.lineTo(col1X + 135, prizesY + 45);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(col2X + 135, prizesY - 5);
      ctx.lineTo(col2X + 135, prizesY + 45);
      ctx.stroke();
    }

    ctx.restore();
  };

  drawPrizeBlock(col1X, 'PRIMER PREMIO', config.firstPrize || 'Coctel de vida + vitamina B12');
  drawPrizeBlock(col2X, 'SEGUNDO PREMIO', config.secondPrize || 'Colageno ARTI FLEX ULTRA', true);
  drawPrizeBlock(col3X, 'TERCER PREMIO', config.thirdPrize || 'Cocktail Antiaging');

  // 8. Bottom Information Bar
  const badgeX = 160;
  const badgeY = 460;
  const badgeW = 310;
  const badgeH = 75;

  ctx.save();
  const pillGrad = ctx.createLinearGradient(badgeX, badgeY, badgeX, badgeY + badgeH);
  if (isLight) {
    pillGrad.addColorStop(0, '#fffbeb');
    pillGrad.addColorStop(1, '#fef3c7');
  } else {
    pillGrad.addColorStop(0, '#0c1b33');
    pillGrad.addColorStop(1, '#050c18');
  }
  ctx.fillStyle = pillGrad;
  ctx.beginPath();
  ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 16);
  ctx.fill();

  ctx.strokeStyle = '#ffb700';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Calendar icon
  const iconX = badgeX + 26;
  const iconY = badgeY + 22;
  ctx.fillStyle = '#ffb700';
  ctx.beginPath();
  ctx.roundRect(iconX, iconY, 28, 28, 4);
  ctx.fill();

  ctx.fillStyle = isLight ? '#fffbeb' : '#0c1b33';
  ctx.fillRect(iconX + 3, iconY + 8, 22, 16);
  ctx.fillStyle = '#d97706';
  ctx.fillRect(iconX + 6, iconY + 11, 4, 3);
  ctx.fillRect(iconX + 12, iconY + 11, 4, 3);
  ctx.fillRect(iconX + 18, iconY + 11, 4, 3);
  ctx.fillRect(iconX + 6, iconY + 17, 4, 3);
  ctx.fillRect(iconX + 12, iconY + 17, 4, 3);
  ctx.fillRect(iconX + 18, iconY + 17, 4, 3);

  // Date and Time Text
  ctx.textAlign = 'left';
  ctx.fillStyle = isLight ? '#78350f' : '#ffffff';
  ctx.font = "700 17px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(config.eventDate || 'Miércoles 30 de diciembre', iconX + 40, badgeY + 34);

  ctx.fillStyle = isLight ? '#b45309' : '#fbbf24';
  ctx.font = "800 20px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(config.eventTime || '5:00 p. m.', iconX + 40, badgeY + 59);

  ctx.strokeStyle = '#ffb700';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(iconX + 40, badgeY + 66);
  ctx.lineTo(badgeX + badgeW - 25, badgeY + 66);
  ctx.stroke();
  ctx.restore();

  // Live broadcast text
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = isLight ? '#4b5563' : '#cbd5e1';
  ctx.font = "500 16px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText('El sorteo se realizará en las oficinas de la Empresa', 760, 485);
  ctx.fillText('sera transmitido por Facebook en vivo', 760, 512);
  ctx.restore();

  // 9. Dotted Perforation Line in #ffb700
  const sepX = 1135;
  ctx.save();
  ctx.fillStyle = '#ffb700';
  const dotSpacing = 16;
  for (let y = innerY + 10; y <= innerY + innerH - 10; y += dotSpacing) {
    ctx.beginPath();
    ctx.arc(sepX, y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 10. RIGHT STUB (Talón de Control)
  // Official Logo on top left of stub
  drawOfficialLogo(ctx, 1250, 105, 52, logoImg);

  // Ticket Number: "№ 0001"
  const numText = `${config.numberPrefix}${ticket.formattedNumber}`;
  ctx.save();
  ctx.textAlign = 'right';
  ctx.font = "italic bold 44px 'Playfair Display', Georgia, serif";
  const numGrad = ctx.createLinearGradient(1550, 90, 1750, 120);
  if (isLight) {
    numGrad.addColorStop(0, '#b45309');
    numGrad.addColorStop(0.5, '#d97706');
    numGrad.addColorStop(1, '#92400e');
    ctx.shadowColor = 'rgba(255, 183, 0, 0.3)';
  } else {
    numGrad.addColorStop(0, '#ffffff');
    numGrad.addColorStop(0.5, '#f5deb3');
    numGrad.addColorStop(1, '#ffffff');
    ctx.shadowColor = 'rgba(212, 175, 55, 0.4)';
  }
  ctx.fillStyle = numGrad;
  ctx.shadowBlur = 6;
  ctx.fillText(numText, 1690, 118);
  ctx.restore();

  // Form Fields on Stub: NOMBRES and TELÉFONO ONLY
  const stubLeftX = 1190;
  const stubLineRightX = 1710;

  const drawStubField = (label: string, value: string, yPos: number) => {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = isLight ? '#78350f' : '#f1f5f9';
    ctx.font = "700 22px 'Plus Jakarta Sans', sans-serif";
    ctx.letterSpacing = '1px';
    ctx.fillText(label, stubLeftX, yPos);

    const labelWidth = ctx.measureText(label).width;
    const lineStartX = stubLeftX + labelWidth + 14;

    ctx.strokeStyle = isLight ? '#ffb700' : '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(lineStartX, yPos + 4);
    ctx.lineTo(stubLineRightX, yPos + 4);
    ctx.stroke();

    if (value && value.trim()) {
      ctx.fillStyle = isLight ? '#92400e' : '#fef08a';
      ctx.font = "700 23px 'Plus Jakarta Sans', Arial, sans-serif";
      const maxValWidth = stubLineRightX - lineStartX - 10;
      let displayVal = value.trim();
      if (ctx.measureText(displayVal).width > maxValWidth) {
        while (ctx.measureText(displayVal + '...').width > maxValWidth && displayVal.length > 5) {
          displayVal = displayVal.slice(0, -1);
        }
        displayVal += '...';
      }
      ctx.fillText(displayVal, lineStartX + 8, yPos - 3);
    }

    ctx.restore();
  };

  drawStubField('NOMBRE:', ticket.nombre || '', 240);
  const formattedTel = ticket.telefono
    ? `${ticket.countryCode ? ticket.countryCode + ' ' : ''}${ticket.telefono}`
    : '';
  drawStubField('TELÉFONO:', formattedTel, 360);

  // 11. Scannable QR verification badge + disclaimer at the bottom of the stub
  const verifyCode = ticket.verificationCode || `SF-${ticket.formattedNumber}-PREVIEW`;
  const verifyUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/verificar/${encodeURIComponent(verifyCode)}`
      : `https://sorteo-boletos.duckdns.org/verificar/${encodeURIComponent(verifyCode)}`;

  let qrImg: HTMLImageElement | null = null;
  try {
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
      width: 220,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    });
    qrImg = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = qrDataUrl;
    });
  } catch {
    qrImg = null;
  }

  if (qrImg) {
    const qrBoxSize = 114;
    const qrX = stubLineRightX - qrBoxSize;
    const qrY = 428;

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(qrX - 6, qrY - 6, qrBoxSize + 12, qrBoxSize + 12, 12);
    ctx.fill();
    ctx.strokeStyle = isLight ? '#ffb700' : 'rgba(255, 183, 0, 0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.drawImage(qrImg, qrX, qrY, qrBoxSize, qrBoxSize);

    ctx.textAlign = 'right';
    ctx.fillStyle = isLight ? '#92400e' : '#fef08a';
    ctx.font = "700 13px 'Space Mono', monospace";
    ctx.fillText(verifyCode, stubLineRightX, qrY - 14);
    ctx.restore();
  }

  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = isLight ? '#6b7280' : '#94a3b8';
  ctx.font = "400 14px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText('Escanea el QR para verificar la autenticidad', stubLeftX, 466);
  ctx.fillText('de tu boleto digital en línea.', stubLeftX, 488);
  ctx.fillText('Conserva este boleto para participar en el sorteo.', stubLeftX, 514);
  ctx.fillStyle = isLight ? '#92400e' : '#cbd5e1';
  ctx.font = "600 12px 'Space Mono', monospace";
  ctx.fillText(`CÓDIGO: ${verifyCode}`, stubLeftX, 540);
  ctx.restore();

  // Atomically copy completed offscreen buffer to visible canvas
  if (canvas.width !== CANVAS_WIDTH) canvas.width = CANVAS_WIDTH;
  if (canvas.height !== CANVAS_HEIGHT) canvas.height = CANVAS_HEIGHT;
  const visibleCtx = canvas.getContext('2d');
  if (visibleCtx) {
    visibleCtx.drawImage(offscreen, 0, 0);
  }
}

/**
 * Generates high-res PNG Data URL for a ticket
 */
export async function generateTicketDataUrl(
  ticket: Ticket,
  config: TicketConfig,
  customImgElement?: HTMLImageElement | null
): Promise<string> {
  const canvas = document.createElement('canvas');
  await renderTicketToCanvas(canvas, ticket, config, customImgElement);
  return canvas.toDataURL('image/png', 1.0);
}

/**
 * Returns a Blob from canvas
 */
export async function getTicketBlob(
  ticket: Ticket,
  config: TicketConfig,
  customImgElement?: HTMLImageElement | null
): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  await renderTicketToCanvas(canvas, ticket, config, customImgElement);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 1.0);
  });
}

/**
 * Copies the ticket image PNG directly to the system clipboard
 */
export async function copyTicketImageToClipboard(
  ticket: Ticket,
  config: TicketConfig,
  customImgElement?: HTMLImageElement | null
): Promise<boolean> {
  try {
    const blob = await getTicketBlob(ticket, config, customImgElement);
    if (!blob) return false;

    if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
      const item = new ClipboardItem({ 'image/png': blob });
      await navigator.clipboard.write([item]);
      return true;
    }
    return false;
  } catch (err) {
    console.warn('Clipboard write image not supported or denied by browser:', err);
    return false;
  }
}

/**
 * Downloads the ticket image to user device
 */
export async function downloadTicketImage(
  ticket: Ticket,
  config: TicketConfig,
  customImgElement?: HTMLImageElement | null
): Promise<void> {
  const dataUrl = await generateTicketDataUrl(ticket, config, customImgElement);
  const link = document.createElement('a');
  link.download = `Boleto_${config.companyName.replace(/\s+/g, '_')}_${ticket.formattedNumber}.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Downloads the ticket as a crisp print-ready PDF document (210 x 70 mm landscape)
 */
export async function downloadTicketPDF(
  ticket: Ticket,
  config: TicketConfig,
  customImgElement?: HTMLImageElement | null
): Promise<void> {
  const dataUrl = await generateTicketDataUrl(ticket, config, customImgElement);
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [210, 70], // 3:1 ticket aspect ratio
  });

  pdf.addImage(dataUrl, 'PNG', 0, 0, 210, 70);
  pdf.save(`Boleto_${config.companyName.replace(/\s+/g, '_')}_${ticket.formattedNumber}.pdf`);
}
