import React, { useEffect, useState } from 'react';
import {
  Users,
  Building2,
  ShieldAlert,
  Database,
  Plus,
  Trash2,
  Download,
  RefreshCw,
  CheckCircle2,
  XCircle,
  ArrowRightLeft,
  Power,
} from 'lucide-react';
import type { Customization } from '../types';
import type { AuthUser, UserRole } from '../utils/auth';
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
  onTenantSwitched: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function AdminSaasView({
  currentUser,
  customization,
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
      });
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      success('Usuario creado correctamente.');
      loadSectionData('team');
    } catch (err: any) {
      error(err?.message || 'No se pudo crear el usuario.');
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
    <div className="w-full space-y-6 pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            Equipo, Seguridad y SaaS
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Empresa activa: <strong className="text-slate-800">{currentUser.tenantName}</strong> • Rol:{' '}
            <span className="uppercase font-bold text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">
              {currentUser.role}
            </span>
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Secciones de administración"
          className="flex flex-wrap gap-1 bg-white p-1 rounded-2xl border border-slate-200 shadow-xs"
        >
          {[
            { id: 'team', label: 'Equipo', icon: Users, show: true },
            { id: 'tenants', label: 'Empresas', icon: Building2, show: isSuperAdmin },
            { id: 'audit', label: 'Auditoría', icon: ShieldAlert, show: true },
            { id: 'backups', label: 'Respaldos', icon: Database, show: true },
          ]
            .filter((t) => t.show)
            .map((tab) => {
              const Icon = tab.icon;
              const active = section === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSection(tab.id as any)}
                  className={`min-h-10 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                    active ? 'text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                  style={{ backgroundColor: active ? customization.primaryColor : 'transparent' }}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
        </div>
      </div>

      {/* SECTION: TEAM & ROLES */}
      {section === 'team' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateUser}
            className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 space-y-4 h-fit shadow-xs"
          >
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Plus className="w-4 h-4" style={{ color: customization.primaryColor }} />
              Agregar Miembro al Equipo
            </h3>
            <p className="text-xs text-slate-500">
              Los <strong>Operadores (Vendedores)</strong> solo pueden emitir boletos y enviarlos por WhatsApp; no pueden alterar premios ni sorteos.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Nombre</label>
              <input
                type="text"
                required
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                placeholder="Ej: María Vendedora"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Correo electrónico</label>
              <input
                type="email"
                required
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                placeholder="vendedor@empresa.com"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Contraseña inicial</label>
              <input
                type="password"
                required
                minLength={6}
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Rol</label>
              <select
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm outline-none bg-white"
              >
                <option value="operator">Operador / Vendedor (Solo Boletos)</option>
                <option value="admin">Administrador (Control total de la empresa)</option>
              </select>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl text-white text-xs font-bold shadow-xs hover:opacity-95 transition cursor-pointer"
              style={{ backgroundColor: customization.primaryColor }}
            >
              Crear Usuario
            </button>
          </form>

          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs overflow-x-auto">
            <h3 className="text-base font-bold text-slate-900 mb-4">
              Usuarios de {currentUser.tenantName} ({users.length})
            </h3>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                  <th className="py-2.5 pr-3">Nombre</th>
                  <th className="py-2.5 pr-3">Correo</th>
                  <th className="py-2.5 pr-3">Rol</th>
                  <th className="py-2.5 pr-3">Estado</th>
                  <th className="py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-3 font-semibold text-slate-900">{u.name}</td>
                    <td className="py-3 pr-3 text-slate-600">{u.email}</td>
                    <td className="py-3 pr-3">
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {u.role === 'operator'
                          ? 'Vendedor'
                          : u.role === 'superadmin'
                          ? 'SuperAdmin'
                          : 'Admin'}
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
                      {u.email !== currentUser.email && u.role !== 'superadmin' && (
                        <>
                          <button
                            onClick={() => handleToggleUserActive(u)}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                            title={u.active ? 'Desactivar' : 'Activar'}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteUser(u)}
                            className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
                            title="Eliminar usuario"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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
      )}

      {/* SECTION: SAAS TENANTS (Superadmin only) */}
      {section === 'tenants' && isSuperAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateTenant}
            className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 space-y-4 h-fit shadow-xs"
          >
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4" style={{ color: customization.primaryColor }} />
              Nueva Empresa Cliente
            </h3>
            <p className="text-xs text-slate-500">
              Cada empresa tiene sus propios boletos, sorteos, colores, logo y equipo completamente aislados.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Nombre de la Empresa</label>
              <input
                type="text"
                required
                value={newTenantName}
                onChange={(e) => setNewTenantName(e.target.value)}
                placeholder="Ej: Clínica Salud Total"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Correo del Admin (opcional)
              </label>
              <input
                type="email"
                value={newTenantEmail}
                onChange={(e) => setNewTenantEmail(e.target.value)}
                placeholder="admin@clinica.com"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Contraseña del Admin (opcional)
              </label>
              <input
                type="password"
                minLength={6}
                value={newTenantPassword}
                onChange={(e) => setNewTenantPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm outline-none focus:border-slate-900"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl text-white text-xs font-bold shadow-xs hover:opacity-95 transition cursor-pointer"
              style={{ backgroundColor: customization.primaryColor }}
            >
              Crear Empresa
            </button>
          </form>

          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h3 className="text-base font-bold text-slate-900">
              Empresas Registradas ({tenants.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {tenants.map((t) => {
                const isCurrent = t.id === currentUser.activeTenantId;
                return (
                  <div
                    key={t.id}
                    className={`p-4 rounded-2xl border transition ${
                      isCurrent ? 'border-indigo-400 bg-indigo-50/40' : 'border-slate-200 bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900 text-sm">{t.name}</p>
                        <p className="text-[11px] font-mono text-slate-500">{t.slug}</p>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          t.active ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {t.active ? 'Activa' : 'Suspendida'}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center gap-3 text-xs text-slate-600">
                      <span>{t.users_count} usuarios</span>
                      <span>•</span>
                      <span>{t.sessions_count} sorteos</span>
                      <span>•</span>
                      <span>{t.tickets_count} boletos</span>
                    </div>

                    <div className="mt-3 pt-3 border-t border-slate-200/70 flex items-center gap-2">
                      {!isCurrent ? (
                        <button
                          onClick={() => handleSwitchTenant(t)}
                          className="flex-1 py-1.5 px-3 rounded-lg bg-slate-900 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-slate-800 cursor-pointer"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          <span>Entrar a este espacio</span>
                        </button>
                      ) : (
                        <span className="flex-1 text-center text-xs font-bold text-indigo-700">
                          Espacio Actual
                        </span>
                      )}
                      {t.id !== 'tenant-default' && (
                        <button
                          onClick={() => handleToggleTenant(t)}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                          title={t.active ? 'Suspender empresa' : 'Reactivar empresa'}
                        >
                          <Power className="w-3.5 h-3.5" />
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
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Auditoría de Inicios de Sesión</h3>
              <p className="text-xs text-slate-500">
                Protección activa contra fuerza bruta (máximo 5 intentos fallidos cada 15 minutos por IP y correo).
              </p>
            </div>
            <button
              onClick={() => loadSectionData('audit')}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          </div>

          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                <th className="py-2 pr-3">Resultado</th>
                <th className="py-2 pr-3">Correo</th>
                <th className="py-2 pr-3">IP</th>
                <th className="py-2 pr-3">Motivo</th>
                <th className="py-2">Fecha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 pr-3">
                    {log.success ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-xs">
                        <CheckCircle2 className="w-4 h-4" /> Éxito
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-rose-600 font-bold text-xs">
                        <XCircle className="w-4 h-4" /> Fallido
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 font-medium text-slate-800">{log.email}</td>
                  <td className="py-2.5 pr-3 font-mono text-xs text-slate-500">{log.ip}</td>
                  <td className="py-2.5 pr-3 text-xs text-slate-600">{log.reason}</td>
                  <td className="py-2.5 text-xs text-slate-500 font-mono">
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
              <h3 className="text-base font-bold text-slate-900">Respaldos Automáticos de SQLite</h3>
              <p className="text-xs text-slate-500">
                El servidor crea copias de seguridad en caliente cada 24 horas en <code>data/backups/</code> y conserva los últimos 14 respaldos.
              </p>
            </div>
            <button
              onClick={handleRunBackup}
              className="px-4 py-2 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs hover:opacity-95 cursor-pointer"
              style={{ backgroundColor: customization.primaryColor }}
            >
              <Database className="w-4 h-4" />
              <span>Crear Respaldo Ahora</span>
            </button>
          </div>

          {backups.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">No hay respaldos registrados todavía.</p>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {backups.map((b) => (
                <div key={b.filename} className="p-3.5 flex items-center justify-between gap-3 bg-white hover:bg-slate-50">
                  <div>
                    <p className="text-sm font-mono font-bold text-slate-900">{b.filename}</p>
                    <p className="text-xs text-slate-500">
                      {formatBytes(b.sizeBytes)} • {new Date(b.createdAt).toLocaleString('es-PE')}
                    </p>
                  </div>
                  {isSuperAdmin && (
                    <a
                      href={`/api/admin/backups/${encodeURIComponent(b.filename)}`}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Descargar .db</span>
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
