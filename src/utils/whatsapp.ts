import { Ticket, TicketConfig } from '../types/ticket';
import { getTicketBlob, copyTicketImageToClipboard, downloadTicketImage } from './ticketCanvas';

export interface ShareResult {
  method: 'native-share' | 'whatsapp-web' | 'copied-image';
  success: boolean;
  copiedToClipboard: boolean;
  downloaded: boolean;
  message?: string;
  waUrl: string;
}

/**
 * Normalizes phone numbers with country code
 */
export function formatPhoneNumber(phone: string, countryCode: string = '+51'): string {
  if (!phone) return '';
  const cleaned = phone.replace(/[^0-9+]/g, '');

  if (cleaned.startsWith('+')) {
    return cleaned.replace('+', '');
  }

  const cleanCode = countryCode.replace(/[^0-9]/g, '');
  if (cleanCode && cleaned.startsWith(cleanCode)) {
    return cleaned;
  }

  return `${cleanCode}${cleaned}`;
}

/**
 * Returns direct WhatsApp URL opening the chat with NO prefilled text
 * as the user only wants the image of the ticket to be sent.
 */
export function getWhatsAppUrl(ticket: Ticket, config: TicketConfig): string {
  const fullPhone = formatPhoneNumber(ticket.telefono, ticket.countryCode);
  if (fullPhone) {
    return `https://wa.me/${fullPhone}`;
  }
  return `https://wa.me/`;
}

/**
 * Shares ONLY the ticket image:
 * 1. Copies image to clipboard so user can press Ctrl + V in the opened WhatsApp chat.
 * 2. Downloads PNG as reliable fallback.
 * 3. Opens WhatsApp Web / App directly to participant with NO text.
 */
export async function shareTicketViaWhatsApp(
  ticket: Ticket,
  config: TicketConfig,
  customImgElement?: HTMLImageElement | null
): Promise<ShareResult> {
  const waUrl = getWhatsAppUrl(ticket, config);
  let copied = false;

  // 1. Try copying image directly to clipboard
  try {
    copied = await copyTicketImageToClipboard(ticket, config, customImgElement);
  } catch (e) {
    console.warn('Could not copy image to clipboard:', e);
  }

  // 2. Try native mobile share if available (Only the image file, NO text)
  try {
    const blob = await getTicketBlob(ticket, config, customImgElement);
    if (blob) {
      const fileName = `Boleto_${config.companyName.replace(/\s+/g, '_')}_${ticket.formattedNumber}.png`;
      const file = new File([blob], fileName, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        navigator.share &&
        navigator.canShare &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
        });
        return {
          method: 'native-share',
          success: true,
          copiedToClipboard: true,
          downloaded: false,
          waUrl,
        };
      }
    }
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        method: 'native-share',
        success: false,
        copiedToClipboard: copied,
        downloaded: false,
        message: 'Compartir cancelado por el usuario.',
        waUrl,
      };
    }
  }

  // 3. Download the PNG image as immediate fallback
  try {
    await downloadTicketImage(ticket, config, customImgElement);
  } catch (e) {
    console.warn('Download fallback issue:', e);
  }

  // 4. Open WhatsApp chat directly with participant (empty message bar)
  window.open(waUrl, '_blank', 'noopener,noreferrer');

  return {
    method: 'whatsapp-web',
    success: true,
    copiedToClipboard: copied,
    downloaded: true,
    message: copied
      ? '¡Boleto copiado al portapapeles! Presiona Ctrl + V en WhatsApp para enviar únicamente la imagen.'
      : 'Boleto descargado. Adjúntalo en el chat de WhatsApp.',
    waUrl,
  };
}
