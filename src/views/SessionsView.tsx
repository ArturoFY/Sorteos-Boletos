import React, { useRef, useState } from 'react';
import { RaffleSession, Participant, Prize, WinnerRecord, RaffleConfig, Customization } from '../types';
import type { Ticket, TicketConfig } from '../types/ticket';
import { FolderOpen, Plus, Save, Trash2, Calendar, Users, Gift, Trophy, Play, Download, Upload, Copy } from 'lucide-react';
import { useNotification } from '../context/NotificationContext';
import ActionMenu from '../components/ActionMenu';

interface SessionsViewProps {
  sessions: RaffleSession[];
  setSessions: React.Dispatch<React.SetStateAction<RaffleSession[]>>;
  currentData: {
    participants: Participant[];
    columns: string[];
    prizes: Prize[];
    winners: WinnerRecord[];
    config: RaffleConfig;
    tickets: Ticket[];
    ticketConfig: TicketConfig;
  };
  onLoadSession: (session: RaffleSession) => void;
  onNewSession: () => void;
  onUpdateSession: (id: string, data: any) => void;
  onSaveNewSession: (session: RaffleSession) => void;
  onDeleteSession?: (id: string) => void;
  activeSessionId: string | null;
  customization: Customization;
  onNextStep?: () => void;
}

export default function SessionsView({
  sessions,
  setSessions,
  currentData,
  onLoadSession,
  onNewSession,
  onUpdateSession,
  onSaveNewSession,
  onDeleteSession,
  activeSessionId,
  customization,
  onNextStep
}: SessionsViewProps) {
  const { success, warning, error, confirm } = useNotification();
  const [newSessionName, setNewSessionName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const importCampaignInputRef = useRef<HTMLInputElement | null>(null);

  const activeSession = sessions.find(s => s.id === activeSessionId);

  const handleExportCampaignJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      version: '2.1',
      session: {
        name: activeSession?.name || 'Campaña Exportada',
        participants: currentData.participants,
        columns: currentData.columns,
        prizes: currentData.prizes,
        winners: currentData.winners,
        config: currentData.config,
        tickets: currentData.tickets,
        ticketConfig: currentData.ticketConfig,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    const safeName = (activeSession?.name || 'campana').replace(/[^a-zA-Z0-9_-]/g, '_');
    link.download = `Respaldo_Campana_${safeName}_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    success('Respaldo completo de la campaña descargado en JSON.');
  };

  const handleImportCampaignJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const src = parsed?.session || parsed;
      if (!src || typeof src !== 'object') {
        throw new Error('Archivo JSON de campaña inválido.');
      }
      const imported: RaffleSession = {
        id: `session-${Date.now()}`,
        name: `${src.name || 'Campaña Importada'} (Importada)`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        participants: Array.isArray(src.participants) ? src.participants : [],
        columns: Array.isArray(src.columns) ? src.columns : [],
        prizes: Array.isArray(src.prizes) ? src.prizes : [],
        winners: Array.isArray(src.winners) ? src.winners : [],
        config: src.config || currentData.config,
        tickets: Array.isArray(src.tickets) ? src.tickets : [],
        ticketConfig: src.ticketConfig || currentData.ticketConfig,
      };
      onSaveNewSession(imported);
      success(`Campaña "${imported.name}" restaurada con ${imported.tickets?.length || 0} boletos.`);
    } catch (err: any) {
      error(err?.message || 'No se pudo leer el archivo JSON de campaña.');
    }
  };

  const handleSave = () => {
    if (!newSessionName.trim()) return;

    const newSession: RaffleSession = {
      id: Date.now().toString(),
      name: newSessionName.trim(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      participants: currentData.participants,
      columns: currentData.columns,
      prizes: currentData.prizes,
      winners: currentData.winners,
      config: currentData.config,
      tickets: currentData.tickets,
      ticketConfig: currentData.ticketConfig,
    };

    onSaveNewSession(newSession);
    setNewSessionName('');
    setIsSaving(false);
    success(`Sorteo "${newSession.name}" guardado con éxito.`);
  };

  const handleUpdateCurrent = () => {
    if (activeSessionId && activeSession) {
      onUpdateSession(activeSessionId, currentData);
      success(`Sorteo "${activeSession.name}" actualizado correctamente.`);
    }
  };

  const handleDelete = (id: string, name: string) => {
    confirm({
      title: '¿Eliminar sorteo guardado?',
      message: `¿Estás seguro de que deseas eliminar el sorteo "${name}"? Esta acción no se puede deshacer.`,
      confirmText: 'Eliminar Sorteo',
      cancelText: 'Cancelar',
      variant: 'danger',
      onConfirm: () => {
        if (onDeleteSession) {
          onDeleteSession(id);
        } else {
          setSessions(prev => prev.filter(s => s.id !== id));
        }
        success(`Sorteo "${name}" eliminado.`);
      }
    });
  };

  const handleNewSessionClick = () => {
    confirm({
      title: '¿Iniciar nuevo sorteo?',
      message: 'Se limpiarán los participantes, premios y ganadores no guardados en la sesión actual para empezar uno nuevo.',
      confirmText: 'Iniciar Nuevo Sorteo',
      cancelText: 'Cancelar',
      variant: 'primary',
      onConfirm: () => {
        onNewSession();
        success('Nuevo sorteo iniciado.');
      }
    });
  };

  const handleLoadSessionClick = (session: RaffleSession) => {
    confirm({
      title: `¿Cargar "${session.name}"?`,
      message: `Se cargarán sus ${session.participants.length} participantes, ${session.prizes.length} premios y ${session.winners.length} ganadores registrados.`,
      confirmText: 'Cargar Sorteo',
      cancelText: 'Cancelar',
      variant: 'primary',
      onConfirm: () => {
        onLoadSession(session);
        success(`Sorteo "${session.name}" cargado.`);
      }
    });
  };

  const sessionOverflowItems = [
    ...(activeSession
      ? [
          {
            id: 'save-copy',
            label: 'Guardar como copia',
            icon: Copy,
            onClick: () => setIsSaving(true),
          },
        ]
      : []),
    {
      id: 'export-json',
      label: 'Exportar respaldo JSON',
      icon: Download,
      onClick: handleExportCampaignJson,
    },
    {
      id: 'import-json',
      label: 'Importar campaña JSON',
      icon: Upload,
      onClick: () => importCampaignInputRef.current?.click(),
    },
  ];

  return (
    <div className="w-full space-y-6 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-3xl font-extrabold text-[var(--text-main)]">Mis Sorteos</h1>
          <p className="text-xs sm:text-sm text-[#7C6E65] mt-0.5">
            Administra tus campañas, cambia de evento o crea un nuevo sorteo.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={importCampaignInputRef}
            type="file"
            accept=".json"
            onChange={handleImportCampaignJson}
            className="hidden"
          />

          {activeSession ? (
            <button
              type="button"
              onClick={handleUpdateCurrent}
              className="clay-btn-neutral min-h-10 flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold cursor-pointer"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>Guardar</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsSaving(true)}
              className="clay-btn-neutral min-h-10 flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold cursor-pointer"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>Guardar</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleNewSessionClick}
            className="clay-btn-primary min-h-10 flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Nuevo Sorteo</span>
          </button>

          <ActionMenu
            label="Más"
            ariaLabel="Más acciones de sorteos"
            items={sessionOverflowItems}
          />
        </div>
      </div>

      {isSaving && (
        <div className="clay-card p-5 sm:p-6 flex flex-col sm:flex-row items-stretch sm:items-end gap-3.5">
          <div className="flex-1">
            <label className="block text-xs font-bold text-[#6B5D54] uppercase tracking-wider mb-1.5">
              Nombre del Sorteo
            </label>
            <input
              type="text"
              value={newSessionName}
              onChange={(e) => setNewSessionName(e.target.value)}
              placeholder="Ej. Gran Sorteo Aniversario Vida C Plus"
              className="clay-input w-full px-4 py-2.5 text-sm"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSave();
              }}
            />
          </div>
          <button
            type="button"
            onClick={handleSave}
            disabled={!newSessionName.trim()}
            className="clay-btn-primary px-5 py-2.5 text-sm disabled:opacity-50 cursor-pointer"
          >
            Confirmar Guardado
          </button>
          <button
            type="button"
            onClick={() => setIsSaving(false)}
            className="clay-btn-neutral px-4 py-2.5 text-sm cursor-pointer"
          >
            Cancelar
          </button>
        </div>
      )}

      {sessions.length === 0 ? (
        <div className="clay-card text-center py-14 px-6 flex flex-col items-center">
          <div className="clay-icon-circle w-16 h-16 mb-4">
            <FolderOpen className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-extrabold text-[var(--text-main)] mb-1">No tienes sorteos guardados</h3>
          <p className="text-[#7C6E65] text-sm max-w-sm mx-auto">
            Puedes cargar participantes y premios, y luego presionar "Guardar" para tenerlos aquí disponibles en cualquier momento.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {sessions.map((session) => {
            const isActive = activeSessionId === session.id;
            return (
              <div
                key={session.id}
                className="clay-card p-5 flex flex-col justify-between"
                style={
                  isActive
                    ? {
                        borderColor: 'var(--color-primary)',
                        boxShadow: '0 0 0 3px var(--color-primary-ring), var(--shadow-clay)',
                      }
                    : undefined
                }
              >
                <div>
                  <div className="flex items-start justify-between mb-4 gap-2">
                    <div className="flex-1 min-w-0">
                      <h3 className="font-extrabold text-[var(--text-main)] text-base sm:text-lg leading-tight truncate" title={session.name}>
                        {session.name}
                      </h3>
                      {isActive && (
                        <span className="clay-badge-primary inline-block mt-1.5 text-[11px] px-2.5 py-0.5">
                          Sorteo Activo
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(session.id, session.name)}
                      className="p-2 text-[#A6978D] hover:text-rose-600 rounded-full hover:bg-rose-50 cursor-pointer shrink-0"
                      title="Eliminar sorteo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-2 mb-5 text-xs sm:text-sm text-[#7C6E65]">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#A6978D]" />
                      <span>{new Date(session.createdAt).toLocaleDateString()}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#A6978D]" />
                      <span className="font-bold text-[var(--text-main)]">{session.participants.length}</span> participantes
                    </div>
                    <div className="flex items-center gap-2">
                      <Gift className="w-4 h-4 text-[#A6978D]" />
                      <span className="font-bold text-[var(--text-main)]">{session.prizes.length}</span> premios
                    </div>
                    <div className="flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-[#A6978D]" />
                      <span className="font-bold text-[var(--text-main)]">{session.winners.length}</span> ganadores
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleLoadSessionClick(session)}
                  className="clay-btn-primary w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  <span>Cargar Sorteo</span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
