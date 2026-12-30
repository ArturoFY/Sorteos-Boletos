import React, { createContext, useContext, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  Info, 
  X, 
  HelpCircle 
} from 'lucide-react';
import { Customization } from '../types';
import { verifyCurrentAdminPassword } from '../utils/auth';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  title?: string;
  message: string;
  duration?: number;
}

export interface ConfirmModalOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'primary' | 'warning';
  requiresPassword?: boolean;
  expectedPassword?: string;
  onConfirm: () => void;
  onCancel?: () => void;
}

interface NotificationContextType {
  toast: (options: { type?: ToastType; title?: string; message: string; duration?: number }) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
  confirm: (options: ConfirmModalOptions) => void;
}

const NotificationContext = createContext<NotificationContextType | null>(null);

export function NotificationProvider({ 
  children,
  customization 
}: { 
  children: React.ReactNode;
  customization: Customization;
}) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmModal, setConfirmModal] = useState<ConfirmModalOptions | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const removeToast = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const toast = useCallback(({ type = 'info', title, message, duration = 4000 }: {
    type?: ToastType;
    title?: string;
    message: string;
    duration?: number;
  }) => {
    const id = Math.random().toString(36).substring(2, 9);
    const newToast: ToastItem = { id, type, title, message, duration };
    setToasts(prev => {
      if (prev.some(t => t.type === type && t.message === message)) {
        return prev;
      }
      return [...prev.slice(-2), newToast];
    });

    if (duration > 0) {
      setTimeout(() => {
        removeToast(id);
      }, duration);
    }
  }, [removeToast]);

  const success = useCallback((message: string, title?: string) => {
    toast({ type: 'success', title: title || 'Éxito', message });
  }, [toast]);

  const error = useCallback((message: string, title?: string) => {
    toast({ type: 'error', title: title || 'Error', message });
  }, [toast]);

  const warning = useCallback((message: string, title?: string) => {
    toast({ type: 'warning', title: title || 'Atención', message });
  }, [toast]);

  const info = useCallback((message: string, title?: string) => {
    toast({ type: 'info', title: title || 'Información', message });
  }, [toast]);

  const confirm = useCallback((options: ConfirmModalOptions) => {
    setPasswordInput('');
    setPasswordError(null);
    setConfirmModal(options);
  }, []);

  const handleModalConfirm = async () => {
    if (!confirmModal) return;

    if (confirmModal.requiresPassword) {
      const isValid = confirmModal.expectedPassword
        ? passwordInput === confirmModal.expectedPassword
        : await verifyCurrentAdminPassword(passwordInput);
      if (!isValid) {
        setPasswordError('Contraseña incorrecta. Acción cancelada.');
        return;
      }
    }

    const onConf = confirmModal.onConfirm;
    setConfirmModal(null);
    setPasswordInput('');
    setPasswordError(null);
    onConf();
  };

  const handleModalCancel = () => {
    if (confirmModal?.onCancel) {
      confirmModal.onCancel();
    }
    setConfirmModal(null);
    setPasswordInput('');
    setPasswordError(null);
  };

  return (
    <NotificationContext.Provider value={{ toast, success, error, warning, info, confirm }}>
      {children}

      {/* Floating System Toasts (Top Right) */}
      <div 
        className="fixed top-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none"
        aria-live="assertive"
      >
        <AnimatePresence>
          {toasts.map(t => {
            let borderColor = 'border-slate-200';
            let bgLight = 'bg-white';
            let textColor = 'text-slate-900';
            let icon = <Info className="w-5 h-5 text-indigo-500 shrink-0" />;

            if (t.type === 'success') {
              borderColor = 'border-emerald-200';
              bgLight = 'bg-emerald-50/95';
              textColor = 'text-emerald-950';
              icon = <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />;
            } else if (t.type === 'error') {
              borderColor = 'border-red-200';
              bgLight = 'bg-red-50/95';
              textColor = 'text-red-950';
              icon = <XCircle className="w-5 h-5 text-red-600 shrink-0" />;
            } else if (t.type === 'warning') {
              borderColor = 'border-amber-200';
              bgLight = 'bg-amber-50/95';
              textColor = 'text-amber-950';
              icon = <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />;
            } else if (t.type === 'info') {
              borderColor = 'border-indigo-100';
              bgLight = 'bg-indigo-50/95';
              textColor = 'text-indigo-950';
              icon = <Info className="w-5 h-5 shrink-0" style={{ color: customization.primaryColor }} />;
            }

            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: -20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 50, scale: 0.9 }}
                transition={{ duration: 0.2 }}
                className={`pointer-events-auto p-4 rounded-2xl shadow-xl border backdrop-blur-md ${bgLight} ${borderColor} ${textColor} flex items-start gap-3 relative`}
                style={{
                  borderLeftWidth: '4px',
                  borderLeftColor: t.type === 'info' ? customization.primaryColor : undefined,
                }}
              >
                {icon}
                <div className="flex-1 min-w-0 pr-4">
                  {t.title && (
                    <h4 className="font-semibold text-xs tracking-wide uppercase opacity-90 mb-0.5">
                      {t.title}
                    </h4>
                  )}
                  <p className="text-sm font-medium leading-relaxed">
                    {t.message}
                  </p>
                </div>
                <button
                  onClick={() => removeToast(t.id)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-black/5 transition-colors absolute top-3 right-3"
                  aria-label="Cerrar notificación"
                >
                  <X className="w-4 h-4" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Floating System Confirmation / Prompt Modal */}
      <AnimatePresence>
        {confirmModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.18 }}
              className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-100 overflow-hidden"
            >
              {/* Header */}
              <div className="p-6 pb-4">
                <div className="flex items-center gap-3">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                    confirmModal.variant === 'danger'
                      ? 'bg-red-100 text-red-600'
                      : confirmModal.variant === 'warning'
                      ? 'bg-amber-100 text-amber-600'
                      : 'bg-indigo-100 text-indigo-600'
                  }`}>
                    {confirmModal.variant === 'danger' ? (
                      <AlertTriangle className="w-6 h-6" />
                    ) : confirmModal.variant === 'warning' ? (
                      <AlertTriangle className="w-6 h-6" />
                    ) : (
                      <HelpCircle className="w-6 h-6" style={{ color: customization.primaryColor }} />
                    )}
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900 leading-tight">
                      {confirmModal.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">Alerta de Seguridad del Sistema</p>
                  </div>
                </div>

                <p className="text-slate-600 text-sm mt-4 leading-relaxed whitespace-pre-line">
                  {confirmModal.message}
                </p>

                {/* Password field if required */}
                {confirmModal.requiresPassword && (
                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1.5">
                      Ingresa tu contraseña para autorizar:
                    </label>
                    <input
                      type="password"
                      autoFocus
                      value={passwordInput}
                      onChange={(e) => {
                        setPasswordInput(e.target.value);
                        setPasswordError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleModalConfirm();
                        }
                      }}
                      placeholder="Contraseña de administrador"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 text-sm text-slate-900 placeholder:text-slate-400"
                    />
                    {passwordError && (
                      <p className="text-red-600 text-xs mt-1.5 font-medium flex items-center gap-1">
                        <XCircle className="w-3.5 h-3.5" />
                        {passwordError}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Actions Footer */}
              <div className="bg-slate-50 px-6 py-4 flex items-center justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleModalCancel}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium text-sm transition-colors"
                >
                  {confirmModal.cancelText || 'Cancelar'}
                </button>
                <button
                  type="button"
                  onClick={handleModalConfirm}
                  className={`px-5 py-2.5 rounded-xl font-medium text-sm text-white shadow-sm transition-transform active:scale-95 ${
                    confirmModal.variant === 'danger'
                      ? 'bg-red-600 hover:bg-red-700'
                      : confirmModal.variant === 'warning'
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'hover:opacity-95'
                  }`}
                  style={{
                    backgroundColor: confirmModal.variant === 'danger' 
                      ? undefined 
                      : confirmModal.variant === 'warning' 
                      ? undefined 
                      : customization.primaryColor
                  }}
                >
                  {confirmModal.confirmText || 'Confirmar'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </NotificationContext.Provider>
  );
}

export function useNotification(): NotificationContextType {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotification must be used within a NotificationProvider');
  }
  return context;
}
