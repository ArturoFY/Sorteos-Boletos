export interface ParticipantData {
  nombre: string;
  telefono: string;
  countryCode: string;
  direccion?: string; // Optional legacy field
  notes?: string;
}

export interface Ticket extends ParticipantData {
  id: string;
  ticketNumber: number;
  formattedNumber: string;
  verificationCode?: string;
  createdBy?: string;
  createdAt: string;
  status: 'issued' | 'delivered' | 'pending';
  lastSharedAt?: string;
}

export interface TicketConfig {
  nextNumber: number;
  numberPadding: number; // 4 for 0001
  numberPrefix: string;  // "№ "
  eventTitle: string;
  companyName: string;
  firstPrize: string;
  secondPrize: string;
  thirdPrize: string;
  eventDate: string;
  eventTime: string;
  eventBroadcastInfo: string;
  legalDisclaimer: string;
  whatsappMessageTemplate: string;
  customLogoUrl?: string | null;
  ticketVariant?: 'original' | 'light';
  useCustomBackground: boolean;
  customBackgroundImage: string | null;
  overlayOffsets: {
    number: { x: number; y: number; fontSize: number };
    nombre: { x: number; y: number; fontSize: number };
    telefono: { x: number; y: number; fontSize: number };
  };
}

export const DEFAULT_TICKET_CONFIG: TicketConfig = {
  nextNumber: 1, // Starts at 0001
  numberPadding: 4,
  numberPrefix: '№ ',
  eventTitle: 'SORTEO ANUAL',
  companyName: 'VIDA C PLUS',
  firstPrize: 'Coctel de vida + vitamina B12',
  secondPrize: 'Colageno ARTI FLEX ULTRA',
  thirdPrize: 'Cocktail Antiaging',
  eventDate: 'Miércoles 30 de diciembre',
  eventTime: '5:00 p. m.',
  eventBroadcastInfo: 'El sorteo se realizará en las oficinas de la Empresa sera transmitido por Facebook en vivo',
  legalDisclaimer: 'El sorte es exclusivo para pacientes que tuvieron servicios de atencion del 01 enero al 30 de diciembre 2026. Conserva tu boleto digitalpara participar en la rifa.',
  whatsappMessageTemplate: '',
  customLogoUrl: '/logo_vida_c.svg',
  ticketVariant: 'original',
  useCustomBackground: false,
  customBackgroundImage: null,
  overlayOffsets: {
    number: { x: 91, y: 15, fontSize: 38 },
    nombre: { x: 74, y: 35, fontSize: 24 },
    telefono: { x: 74, y: 55, fontSize: 24 },
  },
};
