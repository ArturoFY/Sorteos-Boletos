import { DEFAULT_TICKET_CONFIG, Ticket, TicketConfig } from '../types/ticket';

const CURRENT_TICKETS_KEY = 'sorteo_vida_c_plus_tickets_v2';
const LEGACY_TICKETS_KEYS = ['sorteo_vida_c_plus_tickets_v1', 'sorteo_vida_c_plus_tickets'];

const CURRENT_CONFIG_KEY = 'sorteo_vida_c_plus_config_v2';
const LEGACY_CONFIG_KEYS = ['sorteo_vida_c_plus_config_v1', 'sorteo_vida_c_plus_config'];

export function padTicketNumber(num: number, padding: number = 4): string {
  return String(num).padStart(padding, '0');
}

/**
 * Loads tickets with automatic migration from older versions
 * so deployments never lose previously saved tickets!
 */
export function loadTickets(): Ticket[] {
  try {
    // 1. Try current key
    const raw = localStorage.getItem(CURRENT_TICKETS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }

    // 2. Check legacy keys from earlier versions
    for (const legacyKey of LEGACY_TICKETS_KEYS) {
      const legacyRaw = localStorage.getItem(legacyKey);
      if (legacyRaw) {
        const parsed = JSON.parse(legacyRaw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Migrate into current key
          localStorage.setItem(CURRENT_TICKETS_KEY, JSON.stringify(parsed));
          return parsed;
        }
      }
    }

    return [];
  } catch (e) {
    console.error('Error loading tickets from localStorage', e);
    return [];
  }
}

export function saveTickets(tickets: Ticket[]): void {
  try {
    localStorage.setItem(CURRENT_TICKETS_KEY, JSON.stringify(tickets));
  } catch (e) {
    console.error('Error saving tickets to localStorage', e);
  }
}

/**
 * Loads ticket config with automatic migration
 */
export function loadTicketConfig(): TicketConfig {
  try {
    const raw = localStorage.getItem(CURRENT_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_TICKET_CONFIG, ...parsed };
    }

    // Check legacy configs
    for (const legacyKey of LEGACY_CONFIG_KEYS) {
      const legacyRaw = localStorage.getItem(legacyKey);
      if (legacyRaw) {
        const parsed = JSON.parse(legacyRaw);
        const merged = { ...DEFAULT_TICKET_CONFIG, ...parsed };
        localStorage.setItem(CURRENT_CONFIG_KEY, JSON.stringify(merged));
        return merged;
      }
    }

    return DEFAULT_TICKET_CONFIG;
  } catch (e) {
    console.error('Error loading config from localStorage', e);
    return DEFAULT_TICKET_CONFIG;
  }
}

export function saveTicketConfig(config: TicketConfig): void {
  try {
    localStorage.setItem(CURRENT_CONFIG_KEY, JSON.stringify(config));
  } catch (e) {
    console.error('Error saving config to localStorage', e);
  }
}

/**
 * Exports complete control list to CSV formatted for Microsoft Excel
 */
export function exportTicketsToCSV(tickets: Ticket[], config: TicketConfig): void {
  const headers = ['N° Boleto', 'Nombre del Participante', 'Teléfono WhatsApp', 'Fecha y Hora de Emisión', 'Estado'];
  const rows = tickets.map((t) => [
    `"${config.numberPrefix}${t.formattedNumber}"`,
    `"${t.nombre.replace(/"/g, '""')}"`,
    `"${t.countryCode ? t.countryCode + ' ' : ''}${t.telefono}"`,
    `"${new Date(t.createdAt).toLocaleString('es-ES')}"`,
    `"${t.status === 'delivered' ? 'Enviado por WhatsApp' : 'Emitido'}"`,
  ]);

  const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `Control_Boletos_Sorteo_${config.companyName.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
