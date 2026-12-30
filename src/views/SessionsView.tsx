import React, { useRef, useState } from 'react';
import { RaffleSession, Participant, Prize, WinnerRecord, RaffleConfig, Customization } from '../types';
import type { Ticket, TicketConfig } from '../types/ticket';
import {
  FolderOpen,
  Plus,
  Save,
  Trash2,
  Calendar,
  Users,
  Gift,
  Trophy,
  Play,
  Download,
  Upload,
  Copy,
  Edit3,
  ImagePlus,
  X,
  Lock,
  Unlock,
  Loader2,
} from 'lucide-react';
import { useNotification } from '../context/NotificationContext';
import ActionMenu from '../components/ActionMenu';
import { compressPrizeImage } from '../utils/imageCompress';

export interface NewSessionOptions {
  name?: string;
  description?: string;
  logoUrl?: string | null;
  allowOperatorEmission?: boolean;
}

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
  onNewSession: (options?: NewSessionOptions) => void;
  onUpdateSession: (id: string, data: any) => void;
  onSaveNewSession: (session: RaffleSession) => void;
  onDeleteSession?: (id: string) => void;
  activeSessionId: string | null;
  customization: Customization;
  onNextStep?: () => void;
  canEdit?: boolean;
  canDelete?: boolean;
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
  canEdit = true,
  canDelete = true,
}: SessionsViewProps) {
  const { success, error, confirm } = useNotification();
  const [newSessionName, setNewSessionName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const importCampaignInputRef = useRef<HTMLInputElement | null>(null);

  // Modal state for Creating or Editing a session
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formLogoUrl, setFormLogoUrl] = useState<string | null>(null);
  const [formAllowOperators, setFormAllowOperators] = useState<boolean>(true);
  const [isCompressingLogo, setIsCompressingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const activeSession = sessions.find(s => s.id === activeSessionId);

  const openCreateModal = () => {
    setModalMode('create');
    setEditingSessionId(null);
    setFormName(`Sorteo ${new Date().toLocaleDateString('es-PE')}`);
    setFormDescription('');
    setFormLogoUrl(null);
    // Default OFF when creating a second session so existing sellers don't accidentally jump to it!
    setFormAllowOperators(sessions.length === 0);
  };

  const openEditModal = (session: RaffleSession) => {
    setModalMode('edit');
    setEditingSessionId(session.id);
    setFormName(session.name || '');
    setFormDescription(session.config?.sessionDescription || '');
    setFormLogoUrl(session.config?.sessionLogoUrl || null);
    setFormAllowOperators(session.config?.allowOperatorEmission !== false);
  };

  const closeModal = () => {
    setModalMode(null);
    setEditingSessionId(null);
  };

  const handleSelectSessionLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsCompressingLogo(true);
    try {
      const compressed = await compressPrizeImage(file);
      setFormLogoUrl(compressed);
    } catch (err: any) {
      error(err?.message || 'No se pudo procesar el logo de la sesión.');
    } finally {
      setIsCompressingLogo(false);
    }
  };

  const handleSubmitModal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = formName.trim();
    if (!trimmedName) {
      error('Ingresa un nombre para el sorteo.');
      return;
    }

    if (modalMode === 'create') {
      onNewSession({
        name: trimmedName,
        description: formDescription.trim(),
        logoUrl: formLogoUrl,
        allowOperatorEmission: formAllowOperators,
      });
      closeModal();
      success(
        formAllowOperators
          ? `Sorteo "${trimmedName}" creado (vendedores habilitados).`
          : `Sorteo "${trimmedName}" creado solo para administrador (vendedores bloqueados).`
      );
      return;
    }

    if (modalMode === 'edit' && editingSessionId) {
      const target = sessions.find(s => s.id === editingSessionId);
      if (!target) return;
      const updatedConfig: RaffleConfig = {
        ...target.config,
        allowOperatorEmission: formAllowOperators,
        sessionLogoUrl: formLogoUrl,
        sessionDescription: formDescription.trim(),
      };
      onUpdateSession(editingSessionId, {
        name: trimmedName,
        config: updatedConfig,
      });
      closeModal();
      success(`Sorteo "${trimmedName}" actualizado.`);
    }
  };

  const handleQuickToggleOperators = (session: RaffleSession) => {
    const currentlyAllowed = session.config?.allowOperatorEmission !== false;
    const nextAllowed = !currentlyAllowed;
    const updatedConfig: RaffleConfig = {
      ...session.config,
      allowOperatorEmission: nextAllowed,
    };
    onUpdateSession(session.id, { config: updatedConfig });
    success(
      nextAllowed
        ? `Emisión por vendedores ACTIVADA en "${session.name}".`
        : `Emisión por vendedores CERRADA en "${session.name}". Los vendedores no podrán emitir aquí.`
    );
  };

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
    <div className="w-full space-y-6 pb-6 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-3xl font-extrabold text-[var(--text-main)]">Mis Sorteos</h1>
          <p className="text-xs sm:text-sm text-[#7C6E65] mt-0.5 break-words">
            Edita el nombre, logo y controla en qué sorteos pueden emitir boletos tus vendedores.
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

          {canEdit && (
            <button
              type="button"
              onClick={openCreateModal}
              className="clay-btn-primary min-h-10 flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Nuevo Sorteo</span>
            </button>
          )}

          {canEdit && (
            <ActionMenu
              label="Más"
              ariaLabel="Más acciones de sorteos"
              items={sessionOverflowItems}
            />
          )}
        </div>
      </div>

      {isSaving && (
        <div className="clay-card p-5 sm:p-6 flex flex-col sm:flex-row items-stretch sm:items-end gap-3.5">
          <div className="flex-1">
            <label className="block text-xs font-bold text-[#6B5D54] uppercase tracking-wider mb-1.5">
              Nombre de la Copia del Sorteo
            </label>
            <input
              type="text"
              value={newSessionName}
              onChange={(e) => setNewSessionName(e.target.value)}
              placeholder="Ej. Gran Sorteo Aniversario"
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
            Crea un nuevo sorteo para comenzar a emitir boletos y realizar transmisiones en vivo.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {sessions.map((session) => {
            const isActive = activeSessionId === session.id;
            const sellersAllowed = session.config?.allowOperatorEmission !== false;
            const sessionLogo = session.config?.sessionLogoUrl;
            const sessionDesc = session.config?.sessionDescription;

            return (
              <div
                key={session.id}
                className="clay-card p-5 flex flex-col justify-between min-w-0"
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
                  <div className="flex items-start justify-between mb-3 gap-2">
                    <div className="flex items-start gap-2.5 flex-1 min-w-0">
                      {sessionLogo ? (
                        <img
                          src={sessionLogo}
                          alt={session.name}
                          className="w-11 h-11 rounded-xl object-contain border border-[#F0E6DF] bg-[#FAF6F3] p-1 shrink-0"
                        />
                      ) : null}
                      <div className="flex-1 min-w-0">
                        <h3 className="font-extrabold text-[var(--text-main)] text-base sm:text-lg leading-tight break-words" title={session.name}>
                          {session.name}
                        </h3>
                        {sessionDesc && (
                          <p className="text-xs text-[#7C6E65] mt-0.5 line-clamp-2 break-words">
                            {sessionDesc}
                          </p>
                        )}
                      </div>
                    </div>

                    {(canEdit || canDelete) && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditModal(session)}
                            className="p-2 text-[#7C6E65] hover:text-[var(--text-main)] rounded-full hover:bg-[#FAF6F3] cursor-pointer"
                            title="Editar nombre, logo o permisos de vendedores"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(session.id, session.name)}
                            className="p-2 text-[#A6978D] hover:text-rose-600 rounded-full hover:bg-rose-50 cursor-pointer"
                            title="Eliminar sorteo"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Status Badges */}
                  <div className="flex flex-wrap items-center gap-1.5 mb-4">
                    {isActive && (
                      <span className="clay-badge-primary text-[11px] px-2.5 py-0.5">
                        Sorteo Activo
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleQuickToggleOperators(session)}
                      className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border cursor-pointer transition-colors ${
                        sellersAllowed
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                          : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                      }`}
                      title={
                        sellersAllowed
                          ? 'Clic para cerrar emisión de vendedores en este sorteo'
                          : 'Clic para permitir emisión de vendedores en este sorteo'
                      }
                    >
                      {sellersAllowed ? (
                        <>
                          <Unlock className="w-3 h-3" />
                          <span>Vendedores: Activos</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3" />
                          <span>Solo Admin</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="space-y-2 mb-5 text-xs sm:text-sm text-[#7C6E65]">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#A6978D] shrink-0" />
                      <span>{new Date(session.createdAt).toLocaleDateString('es-PE')}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#A6978D] shrink-0" />
                      <span className="font-bold text-[var(--text-main)]">{session.participants.length}</span> participantes
                    </div>
                    <div className="flex items-center gap-2">
                      <Gift className="w-4 h-4 text-[#A6978D] shrink-0" />
                      <span className="font-bold text-[var(--text-main)]">{session.prizes.length}</span> premios
                    </div>
                    <div className="flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-[#A6978D] shrink-0" />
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
                  <span>{isActive ? 'Ir al Sorteo' : 'Cargar Sorteo'}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Session Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-[#F0E6DF] my-auto">
            <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-[#F0E6DF]">
              <div>
                <h3 className="text-lg font-extrabold text-[var(--text-main)]">
                  {modalMode === 'create' ? 'Crear Nuevo Sorteo' : 'Editar Sorteo / Sesión'}
                </h3>
                <p className="text-xs text-[#7C6E65]">
                  Personaliza el nombre, logo propio y el acceso de los vendedores.
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-2 rounded-xl hover:bg-[#FAF6F3] text-[#7C6E65] cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitModal} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#6B5D54] uppercase tracking-wider mb-1.5">
                  Nombre del Sorteo *
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Ej. Sorteo Público Transmisión en Vivo"
                  className="clay-input w-full px-4 py-2.5 text-sm font-semibold"
                  autoFocus
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#6B5D54] uppercase tracking-wider mb-1.5">
                  Descripción / Subtítulo (Opcional)
                </label>
                <input
                  type="text"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Ej. Bloque especial para seguidores en vivo"
                  className="clay-input w-full px-4 py-2.5 text-sm"
                />
              </div>

              {/* Per-session custom logo */}
              <div>
                <label className="block text-xs font-bold text-[#6B5D54] uppercase tracking-wider mb-1.5">
                  Logo Propio de este Sorteo (Opcional, máx. 2 MB)
                </label>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleSelectSessionLogo}
                  className="hidden"
                />
                <div className="flex items-center gap-3">
                  {formLogoUrl ? (
                    <div className="relative w-16 h-16 rounded-2xl border border-[#F0E6DF] bg-[#FAF6F3] p-1.5 flex items-center justify-center shrink-0">
                      <img src={formLogoUrl} alt="Logo sorteo" className="max-w-full max-h-full object-contain rounded-lg" />
                      <button
                        type="button"
                        onClick={() => setFormLogoUrl(null)}
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-slate-900 text-white flex items-center justify-center cursor-pointer hover:bg-rose-600"
                        title="Quitar logo propio"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    disabled={isCompressingLogo}
                    className="clay-btn-neutral px-4 py-2.5 text-xs font-bold flex items-center gap-2 cursor-pointer"
                  >
                    {isCompressingLogo ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ImagePlus className="w-4 h-4" />
                    )}
                    <span>{formLogoUrl ? 'Cambiar logo' : 'Subir logo para este sorteo'}</span>
                  </button>
                </div>
                <p className="text-[11px] text-[#7C6E65] mt-1">
                  Si lo dejas vacío, se usará el logo general configurado en Configuración.
                </p>
              </div>

              {/* Seller / Operator Emission Control */}
              <div className="p-3.5 rounded-2xl border border-[#F0E6DF] bg-[#FAF6F3]">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formAllowOperators}
                    onChange={(e) => setFormAllowOperators(e.target.checked)}
                    className="mt-1 w-4 h-4 rounded accent-[var(--color-primary)] cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <span className="block text-sm font-bold text-[var(--text-main)]">
                      Permitir que los vendedores emitan boletos aquí
                    </span>
                    <span className="block text-xs text-[#7C6E65] mt-0.5">
                      {formAllowOperators
                        ? 'Los vendedores verán este sorteo y podrán generar boletos en su rango.'
                        : 'Solo Administrador: tus vendedores NO se moverán a este sorteo ni emitirán boletos aquí (ideal para sorteos en vivo de la transmisión).'}
                    </span>
                  </div>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="clay-btn-neutral px-4 py-2.5 text-xs sm:text-sm cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isCompressingLogo || !formName.trim()}
                  className="clay-btn-primary px-5 py-2.5 text-xs sm:text-sm cursor-pointer disabled:opacity-50"
                >
                  {modalMode === 'create' ? 'Crear Sorteo' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
