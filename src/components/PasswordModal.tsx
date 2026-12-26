import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Lock, KeyRound, ShieldAlert, X } from 'lucide-react';
import { Customization } from '../types';
import { verifyCurrentAdminPassword } from '../utils/auth';

interface PasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  title: string;
  subtitle: string;
  customization: Customization;
  userEmail?: string | null;
}

export default function PasswordModal({
  isOpen,
  onClose,
  onSuccess,
  title,
  subtitle,
  customization,
  userEmail,
}: PasswordModalProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isVerifying) return;
    setError(null);
    setIsVerifying(true);

    const isValid = await verifyCurrentAdminPassword(password);
    setIsVerifying(false);

    if (isValid) {
      setPassword('');
      setError(null);
      onSuccess();
    } else {
      setError('Contraseña incorrecta. Acceso denegado.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <motion.div
        initial={{ opacity: 0, scale: 0.93, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 relative"
      >
        <button
          onClick={() => {
            setPassword('');
            setError(null);
            onClose();
          }}
          className="absolute top-4 right-4 p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          aria-label="Cerrar modal"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mb-4">
          <Lock className="w-6 h-6" />
        </div>

        <h3 className="text-lg font-bold text-slate-900">{title}</h3>
        <p className="text-xs text-slate-500 mt-1 leading-relaxed">{subtitle}</p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1.5">
              Contraseña Requerida
            </label>
            <div className="relative">
              <input
                type="password"
                autoFocus
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
                placeholder="Ingresa tu contraseña"
                className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500/30 text-sm text-slate-900 placeholder:text-slate-400"
              />
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            </div>
            {error && (
              <p className="text-red-600 text-xs mt-1.5 font-medium flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5" />
                {error}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setPassword('');
                setError(null);
                onClose();
              }}
              className="w-1/2 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium text-sm transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="w-1/2 py-2.5 rounded-xl font-medium text-sm text-white shadow-sm transition-transform active:scale-95 hover:opacity-95"
              style={{ backgroundColor: customization.primaryColor }}
            >
              Desbloquear
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
