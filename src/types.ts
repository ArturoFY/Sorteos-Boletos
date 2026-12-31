import type { Ticket, TicketConfig } from './types/ticket';

export type Participant = Record<string, any> & { _id?: string; _ticketId?: string };

export interface Prize {
  id: string;
  name: string;
  quantity?: number;
  imageUrl?: string | null;
}

export interface RaffleConfig {
  selectedColumns: string[];
  sensitiveColumns: string[];
  seed: string;
  winningAttempt: number;
  allowOperatorEmission?: boolean;
  sessionLogoUrl?: string | null;
  sessionDescription?: string;
  prizeClaimDeadline?: string;
}

export interface Customization {
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  textColor: string;
  fontFamily: string;
  logoUrl: string | null;
}

export interface WinnerRecord {
  participant: Participant;
  date: string;
  seedUsed: string;
  attempt: number;
  prize: Prize;
  whatsappSent?: boolean;
  whatsappSentAt?: string | null;
  claimed?: boolean;
  claimedAt?: string | null;
}

export interface RaffleSession {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  participants: Participant[];
  columns: string[];
  prizes: Prize[];
  winners: WinnerRecord[];
  config: RaffleConfig;
  tickets?: Ticket[];
  ticketConfig?: TicketConfig | null;
}

export interface LiveScreenState {
  roomCode: string;
  sessionName: string;
  phase: 'idle' | 'countdown' | 'raffling' | 'al-agua' | 'winner' | 'manual-decision';
  countdown: number;
  attemptCount: number;
  winningAttempt: number;
  selectedPrize: {
    id: string;
    name: string;
    remaining: number;
    total: number;
    imageUrl?: string | null;
  } | null;
  totalRemainingPrizes: number;
  availablePoolCount: number;
  totalParticipantsCount: number;
  activeParticipant: {
    id: string;
    primaryName: string;
    fields: { label: string; value: string }[];
  } | null;
  latestWinner: {
    participantName: string;
    prizeName: string;
    prizeImageUrl?: string | null;
    date: string;
    seedUsed: string;
    attempt: number;
    fields: { label: string; value: string }[];
  } | null;
  recentWinners: {
    participantName: string;
    prizeName: string;
    prizeImageUrl?: string | null;
    date: string;
    seedUsed: string;
  }[];
  customization: Customization;
  updatedAt: number;
}

