import React, { useRef, useState } from 'react';
import { RaffleSession, Participant, Prize, WinnerRecord, RaffleConfig, Customization } from '../types';
import type { Ticket, TicketConfig } from '../types/ticket';
import { FolderOpen, Plus, Save, Trash2, Calendar, Users, Gift, Trophy, Play, Download, Upload } from 'lucide-react';
import { useNotification } from '../context/NotificationContext';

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

  return (
    <div className="w-full animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
        <div>
          <h2 className="text-3xl font-bold text-gray-800">Mis Sorteos</h2>
          <p className="text-gray-500 mt-1">Guarda tu progreso, exporta/restaura campañas completas o inicia un sorteo nuevo.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={importCampaignInputRef}
            type="file"
            accept=".json"
            onChange={handleImportCampaignJson}
            className="hidden"
          />
          <button
            onClick={handleExportCampaignJson}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold transition-colors cursor-pointer"
            title="Descargar respaldo completo JSON de esta campaña"
          >
            <Download className="w-4 h-4" />
            <span>Exportar JSON</span>
          </button>
          <button
            onClick={() => importCampaignInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold transition-colors cursor-pointer"
            title="Restaurar una campaña desde archivo JSON"
          >
            <Upload className="w-4 h-4" />
            <span>Importar JSON</span>
          </button>
          {currentData.participants.length > 0 && onNextStep && (
            <button
              onClick={onNextStep}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-white font-medium transition-transform hover:scale-105 shadow-sm"
              style={{ backgroundColor: customization.primaryColor }}
            >
              <span>Ver Boletos</span>
              <Play className="w-3.5 h-3.5 fill-white" />
            </button>
          )}
          {activeSession ? (
            <>
              <button
                onClick={handleUpdateCurrent}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-white font-medium transition-colors shadow-sm"
                style={{ backgroundColor: customization.primaryColor }}
              >
                <Save className="w-4 h-4" />
                Actualizar "{activeSession.name}"
              </button>
              <button
                onClick={() => setIsSaving(true)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 font-medium transition-colors"
              >
                Guardar como copia
              </button>
            </>
          ) : (
            <button
              onClick={() => setIsSaving(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-white font-medium transition-colors shadow-sm"
              style={{ backgroundColor: customization.primaryColor }}
            >
              <Save className="w-4 h-4" />
              Guardar Sorteo
            </button>
          )}
          <button
            onClick={handleNewSessionClick}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-gray-700 bg-white border border-gray-200 hover:bg-gray-50 font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            Nuevo Sorteo
          </button>
        </div>
      </div>

      {isSaving && (
        <div className="mb-8 p-6 bg-white rounded-2xl shadow-sm border border-gray-100 flex items-end gap-4">
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700 mb-2">Nombre del Sorteo</label>
            <input
              type="text"
              value={newSessionName}
              onChange={(e) => setNewSessionName(e.target.value)}
              placeholder="Ej. Gran Sorteo Aniversario Vida C Plus"
              className="w-full px-4 py-2 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSave();
              }}
            />
          </div>
          <button
            onClick={handleSave}
            disabled={!newSessionName.trim()}
            className="px-6 py-2 rounded-xl text-white font-medium transition-colors disabled:opacity-50"
            style={{ backgroundColor: customization.primaryColor }}
          >
            Confirmar Guardado
          </button>
          <button
            onClick={() => setIsSaving(false)}
            className="px-4 py-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 font-medium transition-colors"
          >
            Cancelar
          </button>
        </div>
      )}

      {sessions.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-gray-100">
          <FolderOpen className="w-12 h-12 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-800 mb-1">No tienes sorteos guardados</h3>
          <p className="text-gray-500 text-sm max-w-sm mx-auto">
            Puedes cargar participantes y premios, y luego presionar "Guardar Sorteo" para tenerlos aquí disponibles en cualquier momento.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {sessions.map((session) => (
            <div
              key={session.id}
              className={`p-6 bg-white rounded-2xl border transition-all ${
                activeSessionId === session.id
                  ? 'border-indigo-500 shadow-md ring-2 ring-indigo-500/10'
                  : 'border-gray-100 shadow-sm hover:shadow-md'
              }`}
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1 pr-2">
                  <h3 className="font-bold text-gray-800 text-lg leading-tight truncate" title={session.name}>
                    {session.name}
                  </h3>
                  {activeSessionId === session.id && (
                    <span className="inline-block mt-1 text-xs px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-600 font-semibold">
                      Sorteo Activo
                    </span>
                  )}
                </div>
                <button
                  onClick={() => handleDelete(session.id, session.name)}
                  className="p-1.5 text-gray-400 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors"
                  title="Eliminar sorteo"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2 mb-6">
                <div className="flex items-center text-sm text-gray-500 gap-2">
                  <Calendar className="w-4 h-4" />
                  {new Date(session.createdAt).toLocaleDateString()}
                </div>
                <div className="flex items-center text-sm text-gray-500 gap-2">
                  <Users className="w-4 h-4" />
                  <span className="font-medium">{session.participants.length}</span> participantes
                </div>
                <div className="flex items-center text-sm text-gray-500 gap-2">
                  <Gift className="w-4 h-4" />
                  <span className="font-medium">{session.prizes.length}</span> premios
                </div>
                <div className="flex items-center text-sm text-gray-500 gap-2">
                  <Trophy className="w-4 h-4" />
                  <span className="font-medium">{session.winners.length}</span> ganadores
                </div>
              </div>

              <button
                onClick={() => handleLoadSessionClick(session)}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-white font-medium transition-colors"
                style={{ backgroundColor: customization.primaryColor }}
              >
                <Play className="w-4 h-4" />
                Cargar Sorteo
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
