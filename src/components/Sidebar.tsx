import React from 'react';
import { X, Lock } from 'lucide-react';
import { Customization } from '../types';
import type { OperatorPermissions, UserRole } from '../utils/auth';

export interface TabItem {
  id: string;
  label: string;
  shortLabel: string;
  faIcon: string;
  badgeCount?: number;
  requiresAuth?: boolean;
}

interface SidebarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  onRequestSettingsTab?: () => void;
  customization: Customization;
  userEmail?: string | null;
  userRole?: UserRole;
  userPermissions?: OperatorPermissions;
  tenantName?: string;
  onLogout?: () => void;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean | ((prev: boolean) => boolean)) => void;
  isMobileOpen: boolean;
  setIsMobileOpen: (open: boolean) => void;
  stats?: {
    ticketsCount: number;
    participantsCount: number;
    prizesCount: number;
    winnersCount: number;
  };
}

export default function Sidebar({ 
  currentTab, 
  setCurrentTab,
  onRequestSettingsTab,
  customization,
  userEmail,
  userRole = 'admin',
  userPermissions,
  tenantName = 'Vida C Plus',
  onLogout,
  isCollapsed,
  setIsCollapsed,
  isMobileOpen,
  setIsMobileOpen,
  stats
}: SidebarProps) {
  const allTabs: TabItem[] = [
    { 
      id: 'sessions', 
      label: 'Mis Sorteos', 
      shortLabel: 'Sorteos',
      faIcon: 'fa-solid fa-folder-open'
    },
    { 
      id: 'tickets', 
      label: 'Boletos', 
      shortLabel: 'Boletos',
      faIcon: 'fa-solid fa-ticket',
      badgeCount: stats?.ticketsCount
    },
    { 
      id: 'participants', 
      label: 'Participantes', 
      shortLabel: 'Lista',
      faIcon: 'fa-solid fa-users',
      badgeCount: stats?.participantsCount
    },
    { 
      id: 'prizes', 
      label: 'Premios', 
      shortLabel: 'Premios',
      faIcon: 'fa-solid fa-gift',
      badgeCount: stats?.prizesCount
    },
    { 
      id: 'raffle', 
      label: 'Sorteo en Vivo', 
      shortLabel: 'Sortear',
      faIcon: 'fa-solid fa-play'
    },
    { 
      id: 'history', 
      label: 'Historial y Actas', 
      shortLabel: 'Historial',
      faIcon: 'fa-solid fa-clock-rotate-left',
      badgeCount: stats?.winnersCount
    },
    { 
      id: 'admin-saas', 
      label: userRole === 'superadmin' ? 'SaaS & Equipo' : 'Equipo & Backups', 
      shortLabel: 'Equipo',
      faIcon: 'fa-solid fa-shield-halved'
    },
    { 
      id: 'settings', 
      label: 'Configuración', 
      shortLabel: 'Ajustes',
      faIcon: 'fa-solid fa-gear',
      requiresAuth: true
    },
  ];

  const tabs =
    userRole === 'operator'
      ? allTabs.filter((t) => {
          if (t.id === 'admin-saas' || t.id === 'settings') return false;
          if (!userPermissions) return t.id === 'tickets';
          return Boolean(userPermissions.tabs[t.id as keyof OperatorPermissions['tabs']]);
        })
      : allTabs;

  const handleSelectTab = (tabId: string) => {
    if (tabId === 'settings' && onRequestSettingsTab) {
      onRequestSettingsTab();
    } else {
      setCurrentTab(tabId);
    }
    setIsMobileOpen(false);
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div 
          onClick={() => setIsMobileOpen(false)}
          className="lg:hidden fixed inset-0 z-40 bg-slate-900/45"
          aria-hidden="true"
        />
      )}

      {/* Main Sidebar Element — Soft Clay warm surface, GPU-only mobile slide */}
      <aside 
        className={`fixed lg:static top-0 bottom-0 left-0 z-40 flex flex-col bg-[#FFFDFB] border-r border-[#F0E6DF] transition-transform duration-200 ease-out will-change-transform lg:transition-none select-none shadow-[4px_0_24px_-4px_rgba(180,140,110,0.08)] ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${isCollapsed ? 'lg:w-[80px]' : 'lg:w-64'} w-72`}
      >
        {/* Brand / Header */}
        <div className={`h-16 flex items-center border-b border-[#F0E6DF] px-4 ${
          isCollapsed ? 'justify-center' : 'justify-between'
        }`}>
          <div className="flex items-center gap-3 overflow-hidden">
            {customization.logoUrl ? (
              <img 
                src={customization.logoUrl} 
                alt="Logo" 
                className="w-9 h-9 rounded-2xl object-contain bg-[#FAF6F3] p-1 border border-[#F0E6DF] shrink-0" 
              />
            ) : (
              <div 
                className="w-9 h-9 rounded-2xl flex items-center justify-center text-white font-black text-base shrink-0"
                style={{
                  backgroundColor: 'var(--color-primary)',
                  boxShadow: '0 6px 14px -4px var(--color-primary-shadow)',
                }}
              >
                <i className="fa-solid fa-trophy text-white text-sm" aria-hidden="true" />
              </div>
            )}

            {!isCollapsed && (
              <div className="truncate">
                <h1 className="font-extrabold text-[var(--text-main)] text-sm tracking-tight leading-tight truncate">
                  {tenantName}
                </h1>
                <p className="text-[10px] font-bold tracking-wider uppercase" style={{ color: 'var(--color-primary)' }}>
                  {userRole === 'operator' ? 'Modo Vendedor' : 'Sorteos Oficiales'}
                </p>
              </div>
            )}
          </div>

          {/* Mobile close button */}
          <button 
            type="button"
            onClick={() => setIsMobileOpen(false)}
            className="lg:hidden p-1.5 text-[#7C6E65] hover:text-[var(--text-main)] rounded-xl hover:bg-[#FAF6F3]"
            aria-label="Cerrar barra lateral"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* User Mini Profile / Status */}
        {userEmail && (
          <div className={`px-4 py-3 border-b border-[#F0E6DF] bg-[#FAF6F3]/75 ${
            isCollapsed ? 'flex justify-center px-2' : ''
          }`}>
            {isCollapsed ? (
              <div 
                className="w-8 h-8 rounded-full font-extrabold text-xs flex items-center justify-center shrink-0 cursor-default"
                style={{
                  backgroundColor: 'var(--color-primary-soft)',
                  color: 'var(--color-primary)',
                }}
                title={userEmail}
              >
                {userEmail.charAt(0).toUpperCase()}
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <div
                  className="w-8 h-8 rounded-full font-extrabold text-xs flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--color-primary-soft)',
                    color: 'var(--color-primary)',
                  }}
                >
                  {userEmail.charAt(0).toUpperCase()}
                </div>
                <div className="truncate">
                  <p className="text-xs font-bold text-[var(--text-main)] truncate" title={userEmail}>
                    {userEmail}
                  </p>
                  <p className="text-[10px] text-emerald-700 font-bold flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                    {userRole === 'operator' ? 'Vendedor Activo' : userRole === 'superadmin' ? 'Superadmin Activo' : 'Administrador Activo'}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Navigation Section */}
        <nav aria-label="Menú principal" className="flex-1 overflow-y-auto overscroll-contain px-3 py-3.5 space-y-1.5">
          {!isCollapsed && (
            <p className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-[#A6978D]">
              Navegación
            </p>
          )}

          {tabs.map((tab) => {
            const isActive = currentTab === tab.id;
            
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={isCollapsed ? tab.label : undefined}
                title={isCollapsed ? tab.label : undefined}
                className={`w-full min-h-11 group flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm relative cursor-pointer ${
                  isActive 
                    ? 'font-bold' 
                    : 'text-[#6B5D54] hover:text-[var(--text-main)] hover:bg-[var(--color-primary-soft)] font-semibold'
                } ${isCollapsed ? 'justify-center px-2' : 'justify-between'}`}
                style={{
                  backgroundColor: isActive ? 'var(--color-primary)' : 'transparent',
                  color: isActive ? 'var(--color-on-primary)' : undefined,
                  boxShadow: isActive ? '0 6px 16px -4px var(--color-primary-shadow)' : 'none',
                }}
              >
                <div className={`flex items-center gap-3 min-w-0 ${isCollapsed ? 'justify-center' : ''}`}>
                  <div className="relative shrink-0 w-5 text-center">
                    <i className={`${tab.faIcon} text-base`} aria-hidden="true" />
                    {isCollapsed && tab.badgeCount !== undefined && tab.badgeCount > 0 && (
                      <span
                        className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full text-white text-[9px] font-bold flex items-center justify-center tabular-nums"
                        style={{ backgroundColor: 'var(--text-main)' }}
                      >
                        {tab.badgeCount > 99 ? '99+' : tab.badgeCount}
                      </span>
                    )}
                  </div>
                  
                  {!isCollapsed && (
                    <div className="truncate text-left flex items-center gap-2">
                      <span className="truncate">{tab.label}</span>
                      {tab.requiresAuth && (
                        <Lock className={`w-3.5 h-3.5 ${isActive ? 'text-white/80' : 'text-[#A6978D]'}`} aria-hidden="true" />
                      )}
                    </div>
                  )}
                </div>

                {!isCollapsed && tab.badgeCount !== undefined && tab.badgeCount > 0 && (
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded-full font-bold tabular-nums ${
                      isActive ? 'bg-white/25 text-white' : ''
                    }`}
                    style={
                      !isActive
                        ? {
                            backgroundColor: 'var(--color-primary-soft)',
                            color: 'var(--color-primary)',
                          }
                        : undefined
                    }
                  >
                    {tab.badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer Area: Collapse & Logout */}
        <div className="p-3 border-t border-[#F0E6DF] space-y-1">
          {/* Collapse toggle (Desktop only) */}
          <button
            type="button"
            onClick={() => setIsCollapsed(prev => !prev)}
            className={`hidden lg:flex items-center gap-3 w-full px-3.5 py-2.5 rounded-2xl text-xs font-semibold text-[#7C6E65] hover:text-[var(--text-main)] hover:bg-[#FAF6F3] cursor-pointer ${
              isCollapsed ? 'justify-center' : ''
            }`}
            title={isCollapsed ? 'Expandir menú' : 'Contraer menú'}
          >
            {isCollapsed ? (
              <i className="fa-solid fa-chevron-right text-xs" aria-hidden="true" />
            ) : (
              <>
                <i className="fa-solid fa-chevron-left text-xs" aria-hidden="true" />
                <span>Plegar Menú</span>
              </>
            )}
          </button>

          {/* Logout button */}
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className={`flex items-center gap-3 w-full px-3.5 py-2.5 rounded-2xl text-xs font-bold text-rose-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer ${
                isCollapsed ? 'justify-center' : ''
              }`}
              title="Cerrar sesión"
            >
              <i className="fa-solid fa-right-from-bracket text-sm shrink-0" aria-hidden="true" />
              {!isCollapsed && <span>Cerrar Sesión</span>}
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
