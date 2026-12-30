import React, { useEffect, useState } from 'react';
import type { Customization, RaffleSession } from '../types';
import type { AuthUser, OperatorPermissions, UserRole } from '../utils/auth';
import { DEFAULT_OPERATOR_PERMISSIONS } from '../utils/auth';
import {
  AuditLogItem,
  BackupItem,
  createTenantApi,
  createUserApi,
  deleteUserApi,
  fetchAuditLogsApi,
  fetchBackupsApi,
  fetchTenantsApi,
  fetchUsersApi,
  ManagedTenant,
  ManagedUser,
  runBackupApi,
  switchTenantApi,
  updateTenantApi,
  updateUserApi,
} from '../utils/api';
import { useNotification } from '../context/NotificationContext';

interface AdminSaasViewProps {
  currentUser: AuthUser;
  customization: Customization;
  sessions: RaffleSession[];
  onTenantSwitched: () => void;
}

const TAB_PERMISSION_ITEMS: Array<{
  key: keyof OperatorPermissions['tabs'];
  label: string;
  icon: string;
}> = [
  { key: 'tickets', label: 'Boletos', icon: 'fa-solid fa-ticket' },
  { key: 'participants', label: 'Participantes', icon: 'fa-solid fa-users' },
  { key: 'history', label: 'Ganadores / Actas', icon: 'fa-solid fa-trophy' },
  { key: 'prizes', label: 'Premios', icon: 'fa-solid fa-gift' },
  { key: 'raffle', label: 'Sorteo en Vivo', icon: 'fa-solid fa-play' },
  { key: 'sessions', label: 'Mis Sorteos', icon: 'fa-solid fa-folder-open' },
];

const ACTION_PERMISSION_ITEMS: Array<{
  key: keyof OperatorPermissions['actions'];
  label: string;
  icon: string;
}> = [
  { key: 'share', label: 'Compartir WhatsApp', icon: 'fa-brands fa-whatsapp' },
  { key: 'export', label: 'Exportar PDF / CSV', icon: 'fa-solid fa-file-pdf' },
  { key: 'edit', label: 'Editar / Agregar', icon: 'fa-solid fa-pen' },
  { key: 'delete', label: 'Eliminar / Limpiar', icon: 'fa-solid fa-trash' },
  { key: 'runRaffle', label: 'Ejecutar Sorteo', icon: 'fa-solid fa-wand-magic-sparkles' },
];

function cloneDefaultPermissions(): OperatorPermissions {
  return {
    tabs: { ...DEFAULT_OPERATOR_PERMISSIONS.tabs },
    actions: { ...DEFAULT_OPERATOR_PERMISSIONS.actions },
    allowedWinnerSessionIds: [],
  };
}

function summarizeOperatorPermissions(perms?: OperatorPermissions): string[] {
  if (!perms) return ['Solo Boletos'];
  const labels: string[] = [];
  if (perms.tabs.tickets) labels.push('Boletos');
  if (perms.tabs.participants) labels.push('Participantes');
  const winnerSessionsCount = perms.allowedWinnerSessionIds?.length || 0;
  if (perms.tabs.history || winnerSessionsCount > 0) {
    labels.push(
      winnerSessionsCount > 0
        ? `Ganadores (${winnerSessionsCount} ${winnerSessionsCount === 1 ? 'sorteo' : 'sorteos'})`
        : 'Ganadores'
    );
  }
  if (perms.tabs.prizes) labels.push('Premios');
  if (perms.tabs.raffle) labels.push('Sorteo');
  if (perms.tabs.sessions) labels.push('Sesiones');
  return labels.length > 0 ? labels : ['Sin pestañas'];
}

function PermissionsEditor({
  value,
  onChange,
  accentColor,
  sessions,
}: {
  value: OperatorPermissions;
  onChange: (next: OperatorPermissions) => void;
  accentColor: string;
  sessions: RaffleSession[];
}) {
  const toggleTab = (key: keyof OperatorPermissions['tabs']) => {
    const nextChecked = !value.tabs[key];
    onChange({
      ...value,
      tabs: { ...value.tabs, [key]: nextChecked },
      // If admin explicitly turns off history tab, also clear specific winner sessions
      allowedWinnerSessionIds:
        key === 'history' && !nextChecked ? [] : value.allowedWinnerSessionIds || [],
    });
  };

  const toggleAction = (key: keyof OperatorPermissions['actions']) => {
    onChange({
      ...value,
      actions: { ...value.actions, [key]: !value.actions[key] },
    });
  };

  const toggleWinnerSession = (sessionId: string) => {
    const current = value.allowedWinnerSessionIds || [];
    const exists = current.includes(sessionId);
    const nextIds = exists
      ? current.filter((id) => id !== sessionId)
      : [...current, sessionId];
    onChange({
      ...value,
      tabs: {
        ...value.tabs,
        history: nextIds.length > 0 ? true : value.tabs.history,
      },
      allowedWinnerSessionIds: nextIds,
    });
  };

  return (
    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
      <div>
        <p className="text-[11px] font-extrabold text-slate-800 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
          <i className="fa-solid fa-table-columns" style={{ color: accentColor }} aria-hidden="true" />
          <span>Pestañas visibles</span>
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {TAB_PERMISSION_ITEMS.map((item) => {
            const checked = Boolean(value.tabs[item.key]);
            return (
              <label
                key={item.key}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer select-none transition-colors ${
                  checked
                    ? 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                    : 'bg-slate-100/60 border-transparent text-slate-500 hover:bg-white'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleTab(item.key)}
                  className="rounded accent-slate-900 w-3.5 h-3.5 shrink-0"
                  style={{ accentColor }}
                />
                <i className={`${item.icon} text-[11px] opacity-75 shrink-0`} aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Saved raffles whose winners this seller can inspect without needing "Mis Sorteos" */}
      {sessions.length > 0 && (
        <div className="pt-2 border-t border-slate-200/80">
          <p className="text-[11px] font-extrabold text-slate-800 uppercase tracking-wider mb-1 flex items-center gap-1.5">
            <i className="fa-solid fa-trophy" style={{ color: accentColor }} aria-hidden="true" />
            <span>Ver ganadores de sorteos guardados</span>
          </p>
          <p className="text-[10px] text-slate-500 mb-2 leading-snug">
            Marca los sorteos cuyos ganadores podrá ver este vendedor (sin activar &quot;Mis Sorteos&quot;).
          </p>
          <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
            {sessions.map((s) => {
              const checked = (value.allowedWinnerSessionIds || []).includes(s.id);
              const winnersCount = s.winners?.length || 0;
              return (
                <label
                  key={s.id}
                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer select-none transition-colors ${
                    checked
                      ? 'bg-white border-amber-300 text-slate-900 shadow-2xs'
                      : 'bg-slate-100/60 border-transparent text-slate-600 hover:bg-white'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleWinnerSession(s.id)}
                      className="rounded w-3.5 h-3.5 shrink-0"
                      style={{ accentColor }}
                    />
                    <span className="truncate">{s.name}</span>
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-800 shrink-0 tabular-nums">
                    {winnersCount} {winnersCount === 1 ? 'ganador' : 'ganadores'}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      <div className="pt-2 border-t border-slate-200/80">
        <p className="text-[11px] font-extrabold text-slate-800 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
          <i className="fa-solid fa-sliders" style={{ color: accentColor }} aria-hidden="true" />
          <span>Acciones permitidas</span>
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {ACTION_PERMISSION_ITEMS.map((item) => {
            const checked = Boolean(value.actions[item.key]);
            return (
              <label
                key={item.key}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer select-none transition-colors ${
                  checked
                    ? 'bg-white border-slate-300 text-slate-900 shadow-2xs'
                    : 'bg-slate-100/60 border-transparent text-slate-500 hover:bg-white'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleAction(item.key)}
                  className="rounded w-3.5 h-3.5 shrink-0"
                  style={{ accentColor }}
                />
                <i className={`${item.icon} text-[11px] opacity-75 shrink-0`} aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatRangeLabel(start: number | null, end: number | null): string {
  if (start === null && end === null) return 'Sin límite';
  const s = start !== null ? String(start).padStart(4, '0') : '0001';
  const e = end !== null ? String(end).padStart(4, '0') : '∞';
  return `${s} – ${e}`;
}

export default function AdminSaasView({
  currentUser,
  customization,
  sessions,
  onTenantSwitched,
}: AdminSaasViewProps) {
  const { success, error, confirm } = useNotification();
  const isSuperAdmin = currentUser.role === 'superadmin';

  const [section, setSection] = useState<'team' | 'tenants' | 'audit' | 'backups'>('team');
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [tenants, setTenants] = useState<ManagedTenant[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [backups, setBackups] = useState<BackupItem[]>([]);
  const [loading, setLoading] = useState(false);

  // New user form
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('operator');
  const [newRangeStart, setNewRangeStart] = useState('');
  const [newRangeEnd, setNewRangeEnd] = useState('');
  const [newPermissions, setNewPermissions] = useState<OperatorPermissions>(cloneDefaultPermissions);

  // Edit user modal state
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('operator');
  const [editPassword, setEditPassword] = useState('');
  const [editRangeStart, setEditRangeStart] = useState('');
  const [editRangeEnd, setEditRangeEnd] = useState('');
  const [editPermissions, setEditPermissions] = useState<OperatorPermissions>(cloneDefaultPermissions);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // New tenant form
  const [newTenantName, setNewTenantName] = useState('');
  const [newTenantEmail, setNewTenantEmail] = useState('');
  const [newTenantPassword, setNewTenantPassword] = useState('');

  const loadSectionData = async (target = section) => {
    setLoading(true);
    try {
      if (target === 'team') {
        setUsers(await fetchUsersApi());
      } else if (target === 'tenants' && isSuperAdmin) {
        setTenants(await fetchTenantsApi());
      } else if (target === 'audit') {
        setAuditLogs(await fetchAuditLogsApi());
      } else if (target === 'backups') {
        setBackups(await fetchBackupsApi());
      }
    } catch (err: any) {
      error(err?.message || 'Error al cargar datos administrativos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSectionData(section);
  }, [section]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createUserApi({
        name: newUserName.trim() || 'Operador',
        email: newUserEmail.trim(),
        password: newUserPassword,
        role: newUserRole,
        ticketRangeStart: newRangeStart.trim() ? Number(newRangeStart) : null,
        ticketRangeEnd: newRangeEnd.trim() ? Number(newRangeEnd) : null,
        permissions: newUserRole === 'operator' ? newPermissions : undefined,
      });
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      setNewRangeStart('');
      setNewRangeEnd('');
      setNewPermissions(cloneDefaultPermissions());
      success('Miembro del equipo creado correctamente.');
      loadSectionData('team');
    } catch (err: any) {
      error(err?.message || 'No se pudo crear el usuario.');
    }
  };

  const openEditUser = (u: ManagedUser) => {
    setEditingUser(u);
    setEditName(u.name);
    setEditRole(u.role);
    setEditPassword('');
    setEditRangeStart(u.ticket_range_start !== null ? String(u.ticket_range_start) : '');
    setEditRangeEnd(u.ticket_range_end !== null ? String(u.ticket_range_end) : '');
    setEditPermissions(
      u.permissions
        ? {
            tabs: { ...DEFAULT_OPERATOR_PERMISSIONS.tabs, ...u.permissions.tabs },
            actions: { ...DEFAULT_OPERATOR_PERMISSIONS.actions, ...u.permissions.actions },
            allowedWinnerSessionIds: Array.isArray(u.permissions.allowedWinnerSessionIds)
              ? [...u.permissions.allowedWinnerSessionIds]
              : [],
          }
        : cloneDefaultPermissions()
    );
  };

  const handleSaveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setIsSavingEdit(true);
    try {
      await updateUserApi(editingUser.id, {
        name: editName.trim() || editingUser.name,
        role: editingUser.role === 'superadmin' ? 'superadmin' : editRole,
        newPassword: editPassword.trim() ? editPassword.trim() : undefined,
        ticketRangeStart: editRangeStart.trim() ? Number(editRangeStart) : null,
        ticketRangeEnd: editRangeEnd.trim() ? Number(editRangeEnd) : null,
        permissions: editRole === 'operator' ? editPermissions : undefined,
      });
      setEditingUser(null);
      success('Usuario actualizado correctamente.');
      loadSectionData('team');
    } catch (err: any) {
      error(err?.message || 'No se pudo actualizar el usuario.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleToggleUserActive = async (u: ManagedUser) => {
    try {
      await updateUserApi(u.id, { active: !u.active });
      success(`Usuario ${u.active ? 'desactivado' : 'activado'}.`);
      loadSectionData('team');
    } catch (err: any) {
      error(err?.message || 'No se pudo actualizar el usuario.');
    }
  };

  const handleDeleteUser = (u: ManagedUser) => {
    confirm({
      title: '¿Eliminar usuario?',
      message: `Se eliminará la cuenta de ${u.email}. Esta acción no se puede deshacer.`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      variant: 'danger',
      onConfirm: async () => {
        try {
          await deleteUserApi(u.id);
          success('Usuario eliminado.');
          loadSectionData('team');
        } catch (err: any) {
          error(err?.message || 'No se pudo eliminar el usuario.');
        }
      },
    });
  };

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createTenantApi({
        name: newTenantName.trim(),
        adminEmail: newTenantEmail.trim() || undefined,
        adminPassword: newTenantPassword || undefined,
      });
      setNewTenantName('');
      setNewTenantEmail('');
      setNewTenantPassword('');
      success('Empresa creada con su espacio aislado.');
      loadSectionData('tenants');
    } catch (err: any) {
      error(err?.message || 'No se pudo crear la empresa.');
    }
  };

  const handleSwitchTenant = async (tenant: ManagedTenant) => {
    try {
      await switchTenantApi(tenant.id);
      success(`Cambiaste al espacio de trabajo de "${tenant.name}".`);
      onTenantSwitched();
    } catch (err: any) {
      error(err?.message || 'No se pudo cambiar de empresa.');
    }
  };

  const handleToggleTenant = async (tenant: ManagedTenant) => {
    try {
      await updateTenantApi(tenant.id, { active: !tenant.active });
      success(`Empresa ${tenant.active ? 'suspendida' : 'reactivada'}.`);
      loadSectionData('tenants');
    } catch (err: any) {
      error(err?.message || 'Error al actualizar la empresa.');
    }
  };

  const handleRunBackup = async () => {
    try {
      const res = await runBackupApi();
      setBackups(res.backups);
      success(`Respaldo generado: ${res.backup.filename}`);
    } catch (err: any) {
      error(err?.message || 'Error al crear respaldo.');
    }
  };

  return (
    <div className="w-full space-y-5 pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-3xl font-extrabold text-[var(--text-main)]">
            Equipo, Seguridad y SaaS
          </h1>
          <p className="text-xs sm:text-sm text-[#7C6E65] mt-0.5">
            Empresa: <strong className="text-[var(--text-main)]">{currentUser.tenantName}</strong> • Rol:{' '}
            <span className="clay-badge-primary uppercase text-[11px] px-2.5 py-0.5">
              {currentUser.role}
            </span>
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Secciones de administración"
          className="clay-card-sm flex items-center gap-1 p-1.5 overflow-x-auto max-w-full"
        >
          {[
            { id: 'team', label: 'Equipo', icon: 'fa-solid fa-users', show: true },
            { id: 'tenants', label: 'Empresas', icon: 'fa-solid fa-building', show: isSuperAdmin },
            { id: 'audit', label: 'Auditoría', icon: 'fa-solid fa-shield-halved', show: true },
            { id: 'backups', label: 'Respaldos', icon: 'fa-solid fa-database', show: true },
          ]
            .filter((t) => t.show)
            .map((tab) => {
              const active = section === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSection(tab.id as any)}
                  className={`min-h-9 px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    active ? 'text-white' : 'text-[#6B5D54] hover:bg-[var(--color-primary-soft)] hover:text-[var(--text-main)]'
                  }`}
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--color-primary)',
                          boxShadow: '0 4px 12px -2px var(--color-primary-shadow)',
                        }
                      : undefined
                  }
                >
                  <i className={`${tab.icon} text-xs`} aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
        </div>
      </div>

      {/* SECTION: TEAM & ROLES */}
      {section === 'team' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleCreateUser}
            className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 h-fit shadow-xs"
          >
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <i className="fa-solid fa-user-plus text-sm" style={{ color: customization.primaryColor }} aria-hidden="true" />
              <span>Agregar Miembro</span>
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Los <strong>Vendedores</strong> solo ven y gestionan sus propios boletos dentro del rango asignado.
            </p>

            <div>
              <label htmlFor="new-user-name" className="block text-xs font-bold text-slate-700 mb-1">
                Nombre
              </label>
              <input
                id="new-user-name"
                type="text"
                required
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                placeholder="Ej. María Vendedora…"
                className="w-full min-h-10 px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-slate-900"
              />
            </div>

            <div>
              <label htmlFor="new-user-email" className="block text-xs font-bold text-slate-700 mb-1">
                Correo electrónico
              </label>
              <input
                id="new-user-email"
                type="email"
                required
                spellCheck={false}
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                placeholder="vendedor@empresa.com…"
                className="w-full min-h-10 px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-slate-900"
              />
            </div>

            <div>
              <label htmlFor="new-user-pass" className="block text-xs font-bold text-slate-700 mb-1">
                Contraseña inicial
              </label>
              <input
                id="new-user-pass"
                type="password"
                required
                minLength={6}
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres…"
                className="w-full min-h-10 px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-slate-900"
              />
            </div>

            <div>
              <label htmlFor="new-user-role" className="block text-xs font-bold text-slate-700 mb-1">
                Rol
              </label>
              <select
                id="new-user-role"
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                className="w-full min-h-10 px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="operator">Vendedor / Operador (Solo sus boletos)</option>
                <option value="admin">Administrador (Control total)</option>
              </select>
            </div>

            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-2">
              <p className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                <i className="fa-solid fa-ticket text-amber-600" aria-hidden="true" />
                <span>Rango de Boletos (Opcional)</span>
              </p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="new-range-start" className="block text-[11px] font-semibold text-amber-900 mb-1">
                    Desde N°
                  </label>
                  <input
                    id="new-range-start"
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={newRangeStart}
                    onChange={(e) => setNewRangeStart(e.target.value)}
                    placeholder="Ej. 1"
                    className="w-full min-h-9 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-white text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="new-range-end" className="block text-[11px] font-semibold text-amber-900 mb-1">
                    Hasta N°
                  </label>
                  <input
                    id="new-range-end"
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={newRangeEnd}
                    onChange={(e) => setNewRangeEnd(e.target.value)}
                    placeholder="Ej. 100"
                    className="w-full min-h-9 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-white text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
              <p className="text-[10px] text-amber-800/80">
                Déjalo vacío si no tiene límite de numeración.
              </p>
            </div>

            {newUserRole === 'operator' && (
              <PermissionsEditor
                value={newPermissions}
                onChange={setNewPermissions}
                accentColor={customization.primaryColor}
                sessions={sessions}
              />
            )}

            <button
              type="submit"
              className="w-full min-h-11 py-2.5 rounded-xl text-white text-xs font-bold shadow-xs hover:opacity-95 cursor-pointer"
              style={{ backgroundColor: customization.primaryColor }}
            >
              Crear Usuario
            </button>
          </form>

          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs">
            <h2 className="text-base font-bold text-slate-900 mb-4">
              Equipo de {currentUser.tenantName} ({users.length})
            </h2>

            {/* Mobile Cards */}
            <div className="md:hidden space-y-2.5">
              {users.map((u) => (
                <article key={u.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-slate-900 truncate">{u.name}</p>
                      <p className="text-xs text-slate-500 truncate">{u.email}</p>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                        u.active ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {u.active ? 'Activo' : 'Inactivo'}
                    </span>
                  </div>
                  {u.role === 'operator' && (
                    <div className="flex flex-wrap gap-1">
                      {summarizeOperatorPermissions(u.permissions).map((label) => (
                        <span
                          key={label}
                          className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100"
                        >
                          {label}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700">
                        {u.role === 'operator' ? 'Vendedor' : u.role === 'superadmin' ? 'SuperAdmin' : 'Admin'}
                      </span>
                      <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                        {formatRangeLabel(u.ticket_range_start, u.ticket_range_end)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditUser(u)}
                        aria-label={`Editar ${u.name}`}
                        className="min-h-9 min-w-9 p-2 rounded-lg border border-slate-200 bg-white text-slate-700 cursor-pointer"
                      >
                        <i className="fa-solid fa-pen-to-square text-xs" aria-hidden="true" />
                      </button>
                      {u.email !== currentUser.email && u.role !== 'superadmin' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleUserActive(u)}
                            aria-label={u.active ? `Desactivar ${u.name}` : `Activar ${u.name}`}
                            className="min-h-9 min-w-9 p-2 rounded-lg border border-slate-200 bg-white text-slate-600 cursor-pointer"
                          >
                            <i className="fa-solid fa-power-off text-xs" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u)}
                            aria-label={`Eliminar ${u.name}`}
                            className="min-h-9 min-w-9 p-2 rounded-lg border border-rose-200 bg-white text-rose-600 cursor-pointer"
                          >
                            <i className="fa-solid fa-trash text-xs" aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                    <th scope="col" className="py-2.5 pr-3">Nombre</th>
                    <th scope="col" className="py-2.5 pr-3">Correo</th>
                    <th scope="col" className="py-2.5 pr-3">Rol y Permisos</th>
                    <th scope="col" className="py-2.5 pr-3">Rango Boletos</th>
                    <th scope="col" className="py-2.5 pr-3">Estado</th>
                    <th scope="col" className="py-2.5 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-3 font-semibold text-slate-900">{u.name}</td>
                      <td className="py-3 pr-3 text-slate-600 text-xs">{u.email}</td>
                      <td className="py-3 pr-3">
                        <div className="flex flex-col gap-1 items-start">
                          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            {u.role === 'operator'
                              ? 'Vendedor'
                              : u.role === 'superadmin'
                              ? 'SuperAdmin'
                              : 'Admin'}
                          </span>
                          {u.role === 'operator' && (
                            <div className="flex flex-wrap gap-1 max-w-[220px]">
                              {summarizeOperatorPermissions(u.permissions).map((label) => (
                                <span
                                  key={label}
                                  className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700"
                                >
                                  {label}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <span className="text-xs font-mono tabular-nums font-bold px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900">
                          {formatRangeLabel(u.ticket_range_start, u.ticket_range_end)}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                            u.active ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {u.active ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      <td className="py-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          aria-label={`Editar ${u.name}`}
                          title="Editar nombre, rol, contraseña o rango"
                          className="min-h-8 min-w-8 p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                        >
                          <i className="fa-solid fa-pen-to-square text-xs" aria-hidden="true" />
                        </button>
                        {u.email !== currentUser.email && u.role !== 'superadmin' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleUserActive(u)}
                              aria-label={u.active ? `Desactivar ${u.name}` : `Activar ${u.name}`}
                              title={u.active ? 'Desactivar' : 'Activar'}
                              className="min-h-8 min-w-8 p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                            >
                              <i className="fa-solid fa-power-off text-xs" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u)}
                              aria-label={`Eliminar ${u.name}`}
                              title="Eliminar usuario"
                              className="min-h-8 min-w-8 p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
                            >
                              <i className="fa-solid fa-trash text-xs" aria-hidden="true" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION: SAAS TENANTS */}
      {section === 'tenants' && isSuperAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleCreateTenant}
            className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 space-y-3.5 h-fit shadow-xs"
          >
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <i className="fa-solid fa-building text-sm" style={{ color: customization.primaryColor }} aria-hidden="true" />
              <span>Nueva Empresa Cliente</span>
            </h2>
            <p className="text-xs text-slate-500">
              Cada empresa tiene sus propios boletos, sorteos, colores, logo y equipo completamente aislados.
            </p>

            <div>
              <label htmlFor="new-tenant-name" className="block text-xs font-bold text-slate-700 mb-1">
                Nombre de la Empresa
              </label>
              <input
                id="new-tenant-name"
                type="text"
                required
                value={newTenantName}
                onChange={(e) => setNewTenantName(e.target.value)}
                placeholder="Ej. Clínica Salud Total…"
                className="w-full min-h-10 px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label htmlFor="new-tenant-email" className="block text-xs font-bold text-slate-700 mb-1">
                Correo del Admin (opcional)
              </label>
              <input
                id="new-tenant-email"
                type="email"
                value={newTenantEmail}
                onChange={(e) => setNewTenantEmail(e.target.value)}
                placeholder="admin@clinica.com…"
                className="w-full min-h-10 px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label htmlFor="new-tenant-pass" className="block text-xs font-bold text-slate-700 mb-1">
                Contraseña del Admin (opcional)
              </label>
              <input
                id="new-tenant-pass"
                type="password"
                minLength={6}
                value={newTenantPassword}
                onChange={(e) => setNewTenantPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres…"
                className="w-full min-h-10 px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-11 py-2.5 rounded-xl text-white text-xs font-bold shadow-xs hover:opacity-95 cursor-pointer"
              style={{ backgroundColor: customization.primaryColor }}
            >
              Crear Empresa
            </button>
          </form>

          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Empresas Registradas ({tenants.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {tenants.map((t) => {
                const isCurrent = t.id === currentUser.activeTenantId;
                return (
                  <div
                    key={t.id}
                    className={`p-4 rounded-2xl border ${
                      isCurrent ? 'border-indigo-400 bg-indigo-50/40' : 'border-slate-200 bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 text-sm truncate">{t.name}</p>
                        <p className="text-[11px] font-mono text-slate-500 truncate">{t.slug}</p>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                          t.active ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {t.active ? 'Activa' : 'Suspendida'}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center gap-3 text-xs text-slate-600 tabular-nums">
                      <span>{t.users_count} usuarios</span>
                      <span>•</span>
                      <span>{t.sessions_count} sorteos</span>
                      <span>•</span>
                      <span>{t.tickets_count} boletos</span>
                    </div>

                    <div className="mt-3 pt-3 border-t border-slate-200/70 flex items-center gap-2">
                      {!isCurrent ? (
                        <button
                          type="button"
                          onClick={() => handleSwitchTenant(t)}
                          className="flex-1 min-h-9 py-1.5 px-3 rounded-lg bg-slate-900 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-slate-800 cursor-pointer"
                        >
                          <i className="fa-solid fa-right-left text-xs" aria-hidden="true" />
                          <span>Entrar a este espacio</span>
                        </button>
                      ) : (
                        <span className="flex-1 text-center text-xs font-bold text-indigo-700">
                          Espacio Actual
                        </span>
                      )}
                      {t.id !== 'tenant-default' && (
                        <button
                          type="button"
                          onClick={() => handleToggleTenant(t)}
                          aria-label={t.active ? `Suspender ${t.name}` : `Reactivar ${t.name}`}
                          className="min-h-9 min-w-9 p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                        >
                          <i className="fa-solid fa-power-off text-xs" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SECTION: LOGIN AUDIT LOGS */}
      {section === 'audit' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs overflow-x-auto">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Auditoría de Inicios de Sesión</h2>
              <p className="text-xs text-slate-500">
                Protección activa contra fuerza bruta (máximo 5 intentos fallidos cada 15 min).
              </p>
            </div>
            <button
              type="button"
              onClick={() => loadSectionData('audit')}
              className="min-h-9 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <i className={`fa-solid fa-arrows-rotate text-xs ${loading ? 'fa-spin' : ''}`} aria-hidden="true" />
              <span>Actualizar</span>
            </button>
          </div>

          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                <th scope="col" className="py-2 pr-3">Resultado</th>
                <th scope="col" className="py-2 pr-3">Correo</th>
                <th scope="col" className="py-2 pr-3">IP</th>
                <th scope="col" className="py-2 pr-3">Motivo</th>
                <th scope="col" className="py-2">Fecha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 pr-3">
                    {log.success ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-xs">
                        <i className="fa-solid fa-circle-check" aria-hidden="true" /> Éxito
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-rose-600 font-bold text-xs">
                        <i className="fa-solid fa-circle-xmark" aria-hidden="true" /> Fallido
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 font-medium text-slate-800">{log.email}</td>
                  <td className="py-2.5 pr-3 font-mono text-xs text-slate-500">{log.ip}</td>
                  <td className="py-2.5 pr-3 text-xs text-slate-600">{log.reason}</td>
                  <td className="py-2.5 text-xs text-slate-500 font-mono tabular-nums">
                    {new Date(log.created_at).toLocaleString('es-PE')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* SECTION: SQLITE BACKUPS */}
      {section === 'backups' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Respaldos Automáticos de SQLite</h2>
              <p className="text-xs text-slate-500">
                Copia en caliente cada 24 h en <code>data/backups/</code> con retención de 14 días.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunBackup}
              className="min-h-10 px-4 py-2 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs hover:opacity-95 cursor-pointer"
              style={{ backgroundColor: customization.primaryColor }}
            >
              <i className="fa-solid fa-database text-xs" aria-hidden="true" />
              <span>Crear Respaldo Ahora</span>
            </button>
          </div>

          {backups.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">No hay respaldos registrados todavía.</p>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {backups.map((b) => (
                <div key={b.filename} className="p-3.5 flex items-center justify-between gap-3 bg-white hover:bg-slate-50">
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-mono font-bold text-slate-900 truncate">{b.filename}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {formatBytes(b.sizeBytes)} • {new Date(b.createdAt).toLocaleString('es-PE')}
                    </p>
                  </div>
                  {isSuperAdmin && (
                    <a
                      href={`/api/admin/backups/${encodeURIComponent(b.filename)}`}
                      className="min-h-9 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 shrink-0"
                    >
                      <i className="fa-solid fa-download text-xs" aria-hidden="true" />
                      <span>Descargar</span>
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* EDIT USER MODAL */}
      {editingUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Editar miembro del equipo"
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overscroll-contain"
          onClick={() => setEditingUser(null)}
        >
          <form
            onSubmit={handleSaveEditUser}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white rounded-3xl border border-slate-200 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">Editar Miembro</h3>
                <p className="text-xs text-slate-500">{editingUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                aria-label="Cerrar ventana"
                className="min-h-9 min-w-9 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
            </div>

            <div>
              <label htmlFor="edit-user-name" className="block text-xs font-bold text-slate-700 mb-1">
                Nombre
              </label>
              <input
                id="edit-user-name"
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full min-h-10 px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            {editingUser.role !== 'superadmin' && (
              <div>
                <label htmlFor="edit-user-role" className="block text-xs font-bold text-slate-700 mb-1">
                  Rol
                </label>
                <select
                  id="edit-user-role"
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="w-full min-h-10 px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="operator">Vendedor / Operador (Permisos personalizados)</option>
                  <option value="admin">Administrador (Control total)</option>
                </select>
              </div>
            )}

            <div>
              <label htmlFor="edit-user-pass" className="block text-xs font-bold text-slate-700 mb-1">
                Nueva contraseña (dejar vacío para no cambiar)
              </label>
              <input
                id="edit-user-pass"
                type="password"
                minLength={6}
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full min-h-10 px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
              <p className="text-xs font-bold text-amber-950">Rango de Boletos Asignado</p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="edit-range-start" className="block text-[11px] font-semibold text-amber-900 mb-1">
                    Desde N°
                  </label>
                  <input
                    id="edit-range-start"
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={editRangeStart}
                    onChange={(e) => setEditRangeStart(e.target.value)}
                    placeholder="Sin límite"
                    className="w-full min-h-9 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-white text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="edit-range-end" className="block text-[11px] font-semibold text-amber-900 mb-1">
                    Hasta N°
                  </label>
                  <input
                    id="edit-range-end"
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={editRangeEnd}
                    onChange={(e) => setEditRangeEnd(e.target.value)}
                    placeholder="Sin límite"
                    className="w-full min-h-9 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-white text-sm font-mono tabular-nums"
                  />
                </div>
              </div>
            </div>

            {editingUser.role !== 'superadmin' && editRole === 'operator' && (
              <PermissionsEditor
                value={editPermissions}
                onChange={setEditPermissions}
                accentColor={customization.primaryColor}
                sessions={sessions}
              />
            )}

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="flex-1 min-h-11 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSavingEdit}
                className="flex-1 min-h-11 rounded-xl text-white text-xs font-bold shadow-xs hover:opacity-95 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: customization.primaryColor }}
              >
                {isSavingEdit ? 'Guardando…' : 'Guardar Cambios'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
