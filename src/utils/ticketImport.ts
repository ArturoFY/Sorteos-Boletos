import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { Ticket, TicketConfig } from '../types/ticket';
import { padTicketNumber } from './ticketStorage';

export interface TicketImportResult {
  importedTickets: Ticket[];
  skippedDuplicates: number;
  nextNumber: number;
}

function normalizeKey(key: string): string {
  return String(key || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function pickField(row: Record<string, any>, aliases: string[]): string {
  const entries = Object.entries(row);
  for (const alias of aliases) {
    const normAlias = normalizeKey(alias);
    const exact = entries.find(([k]) => normalizeKey(k) === normAlias);
    if (exact && exact[1] !== undefined && exact[1] !== null && String(exact[1]).trim() !== '') {
      return String(exact[1]).trim();
    }
  }
  for (const alias of aliases) {
    const normAlias = normalizeKey(alias);
    const partial = entries.find(([k]) => normalizeKey(k).includes(normAlias));
    if (partial && partial[1] !== undefined && partial[1] !== null && String(partial[1]).trim() !== '') {
      return String(partial[1]).trim();
    }
  }
  return '';
}

function parsePhoneAndCountryCode(rawPhone: string): { countryCode: string; telefono: string } {
  const cleaned = rawPhone.trim();
  if (!cleaned) return { countryCode: '+51', telefono: '' };

  // Match "+51 987654321" or "+51987654321"
  const matchWithSpace = cleaned.match(/^(\+\d{1,3})\s+(.+)$/);
  if (matchWithSpace) {
    return {
      countryCode: matchWithSpace[1],
      telefono: matchWithSpace[2].trim(),
    };
  }

  const matchPeru = cleaned.match(/^\+51(\d{9})$/);
  if (matchPeru) {
    return { countryCode: '+51', telefono: matchPeru[1] };
  }

  const matchGeneric = cleaned.match(/^(\+\d{1,3})(\d{7,12})$/);
  if (matchGeneric) {
    return { countryCode: matchGeneric[1], telefono: matchGeneric[2] };
  }

  return { countryCode: '+51', telefono: cleaned };
}

function parseTicketNumber(rawNumber: string): number | null {
  if (!rawNumber) return null;
  const digits = rawNumber.replace(/[^0-9]/g, '');
  if (!digits) return null;
  const num = parseInt(digits, 10);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function parseDateToISO(rawDate: string): string {
  if (!rawDate) return new Date().toISOString();
  const parsed = Date.parse(rawDate);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString();
  }
  // Support es-ES / es-PE "dd/mm/yyyy, hh:mm:ss"
  const esMatch = rawDate.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (esMatch) {
    const [, dd, mm, yyyy, hh = '0', min = '0', ss = '0'] = esMatch;
    const d = new Date(
      Number(yyyy),
      Number(mm) - 1,
      Number(dd),
      Number(hh),
      Number(min),
      Number(ss)
    );
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return new Date().toISOString();
}

async function readRowsFromFile(file: File): Promise<Record<string, any>[]> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.json')) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) return parsed;
    if (Array.isArray(parsed?.tickets)) return parsed.tickets;
    return [];
  }

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) return [];
    const sheet = workbook.Sheets[firstSheetName];
    return XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: '' });
  }

  // Default: CSV
  const text = await file.text();
  const parsed = Papa.parse<Record<string, any>>(text, {
    header: true,
    skipEmptyLines: true,
  });
  return parsed.data || [];
}

export async function importTicketsFromFile(
  file: File,
  existingTickets: Ticket[],
  config: TicketConfig
): Promise<TicketImportResult> {
  const rows = await readRowsFromFile(file);
  if (rows.length === 0) {
    throw new Error('El archivo está vacío o no tiene filas válidas.');
  }

  const existingNumbers = new Set(existingTickets.map((t) => t.ticketNumber));
  let maxNumber = Math.max(
    config.nextNumber - 1,
    ...existingTickets.map((t) => t.ticketNumber),
    0
  );

  const importedTickets: Ticket[] = [];
  let skippedDuplicates = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];

    // Support direct JSON export from old localStorage Ticket[] format
    const rawNum =
      row.ticketNumber !== undefined
        ? String(row.ticketNumber)
        : pickField(row, ['N° Boleto', 'No Boleto', 'Boleto', 'Numero', 'Número', 'Ticket', 'Correlativo']);

    const nombre =
      typeof row.nombre === 'string' && row.nombre.trim()
        ? row.nombre.trim()
        : pickField(row, ['Nombre del Participante', 'Participante', 'Nombre', 'Nombres', 'Cliente', 'Paciente']);

    if (!nombre) continue;

    let ticketNumber = parseTicketNumber(rawNum);
    if (ticketNumber === null) {
      ticketNumber = maxNumber + 1;
    }

    if (existingNumbers.has(ticketNumber)) {
      skippedDuplicates++;
      continue;
    }
    existingNumbers.add(ticketNumber);
    if (ticketNumber > maxNumber) {
      maxNumber = ticketNumber;
    }

    const rawPhone =
      typeof row.telefono === 'string' && row.telefono.trim()
        ? `${row.countryCode ? row.countryCode + ' ' : ''}${row.telefono}`
        : pickField(row, ['Teléfono WhatsApp', 'Telefono WhatsApp', 'Teléfono', 'Telefono', 'WhatsApp', 'Celular', 'Movil']);

    const { countryCode, telefono } = parsePhoneAndCountryCode(rawPhone);

    const rawStatus =
      typeof row.status === 'string'
        ? row.status
        : pickField(row, ['Estado', 'Status']);
    const normStatus = normalizeKey(rawStatus);
    const status: Ticket['status'] =
      normStatus.includes('enviado') || normStatus.includes('delivered') || normStatus.includes('whatsapp')
        ? 'delivered'
        : 'issued';

    const rawDate =
      typeof row.createdAt === 'string'
        ? row.createdAt
        : pickField(row, ['Fecha y Hora de Emisión', 'Fecha', 'CreatedAt']);

    const formattedNumber = padTicketNumber(ticketNumber, config.numberPadding);

    importedTickets.push({
      id: `ticket-imp-${Date.now()}-${ticketNumber}-${i}`,
      ticketNumber,
      formattedNumber,
      nombre,
      telefono,
      countryCode,
      createdAt: parseDateToISO(rawDate),
      status,
    });
  }

  if (importedTickets.length === 0 && skippedDuplicates === 0) {
    throw new Error(
      'No se encontraron columnas de nombre/participante válidas. Usa el CSV exportado desde "Exportar Excel".'
    );
  }

  // Sort newest / highest ticket number first for the history table
  importedTickets.sort((a, b) => b.ticketNumber - a.ticketNumber);

  return {
    importedTickets,
    skippedDuplicates,
    nextNumber: maxNumber + 1,
  };
}
