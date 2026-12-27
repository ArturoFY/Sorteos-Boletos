import React, { useState } from 'react';
import { RaffleConfig, Customization } from '../types';
import { 
  Settings, 
  EyeOff, 
  CheckCircle2, 
  Palette, 
  Image as ImageIcon, 
  Type, 
  Hash, 
  KeyRound, 
  Check, 
  Trash2, 
  AlertTriangle,
  RotateCcw
} from 'lucide-react';
import { updateCustomPassword } from '../utils/auth';
import { useNotification } from '../context/NotificationContext';

interface SettingsViewProps {
  columns: string[];
  config: RaffleConfig;
  setConfig: React.Dispatch<React.SetStateAction<RaffleConfig>>;
  customization: Customization;
  setCustomization: React.Dispatch<React.SetStateAction<Customization>>;
  userEmail?: string | null;
  onResetAllData?: () => void;
}

export default function SettingsView({ 
  columns, 
  config, 
  setConfig, 
  customization, 
  setCustomization, 
  userEmail,
  onResetAllData
}: SettingsViewProps) {
  const { success, error, confirm } = useNotification();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!newPassword || newPassword.length < 6) {
      error('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      error('Las contraseñas no coinciden.');
      return;
    }

    if (userEmail) {
      const result = await updateCustomPassword(newPassword);
      if (result.ok) {
        success('Contraseña actualizada correctamente en el servidor.', 'Seguridad');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        error(result.error || 'No se pudo actualizar la contraseña.');
      }
    }
  };

  const handleTriggerReset = () => {
    confirm({
      title: '¿Borrar todo el almacenamiento y empezar de nuevo?',
      message: 'Esta acción eliminará TODOS los sorteos guardados, listas de participantes cargadas, premios configurados e historial de ganadores del navegador.\n\nPara confirmar esta acción irreversible, ingresa tu contraseña de administrador:',
      confirmText: 'Borrar Todo y Empezar de Nuevo',
      cancelText: 'Cancelar',
      variant: 'danger',
      requiresPassword: true,
      onConfirm: () => {
        if (onResetAllData) {
          onResetAllData();
        }
      }
    });
  };

  const toggleColumn = (col: string) => {
    setConfig(prev => {
      const isSelected = prev.selectedColumns.includes(col);
      if (isSelected) {
        return {
          ...prev,
          selectedColumns: prev.selectedColumns.filter(c => c !== col),
          sensitiveColumns: prev.sensitiveColumns.filter(c => c !== col)
        };
      } else {
        return {
          ...prev,
          selectedColumns: [...prev.selectedColumns, col]
        };
      }
    });
  };

  const toggleSensitive = (col: string) => {
    setConfig(prev => {
      const isSensitive = prev.sensitiveColumns.includes(col);
      if (isSensitive) {
        return {
          ...prev,
          sensitiveColumns: prev.sensitiveColumns.filter(c => c !== col)
        };
      } else {
        return {
          ...prev,
          sensitiveColumns: [...prev.sensitiveColumns, col]
        };
      }
    });
  };

  return (
    <div className="w-full space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-3xl font-extrabold text-[var(--text-main)]">Configuración</h2>
          <p className="text-xs sm:text-sm text-[#7C6E65] mt-0.5">
            Personaliza la seguridad, apariencia visual y los parámetros del sorteo en tiempo real.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCustomization((prev) => ({
              ...prev,
              primaryColor: '#F26522',
              secondaryColor: '#FFD6B8',
              backgroundColor: '#FDF8F5',
              textColor: '#2D241E',
              fontFamily: "'Plus Jakarta Sans', 'Baloo 2', 'Nunito', system-ui, sans-serif",
            }));
            success('Paleta Friendly SaaS restaurada.');
          }}
          className="clay-btn-soft px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Tema Friendly por defecto</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Col 1: Sorteo y Columnas */}
        <div className="space-y-6">
          <div className="clay-card p-5 sm:p-6">
            <h3 className="text-lg sm:text-xl font-extrabold text-[var(--text-main)] mb-4 flex items-center gap-2.5">
              <span className="clay-icon-circle w-9 h-9 shrink-0">
                <Hash className="w-4 h-4" />
              </span>
              Parámetros del Sorteo
            </h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#6B5D54] uppercase tracking-wider mb-1">
                  Intento Ganador (N-ésimo intento)
                </label>
                <p className="text-xs text-[#7C6E65] mb-2">
                  Define qué intento será el ganador definitivo (ej: 1 para el primero, 3 para "el tercero gana").
                </p>
                <input 
                  type="number" 
                  min="1" 
                  max="10"
                  value={config.winningAttempt}
                  onChange={(e) => setConfig({ ...config, winningAttempt: parseInt(e.target.value) || 1 })}
                  className="clay-input w-full px-3.5 py-2.5 text-sm font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#6B5D54] uppercase tracking-wider mb-1.5">
                  Semilla Aleatoria de Cifrado
                </label>
                <div className="flex gap-2">
                  <input 
                    type="text" 
                    value={config.seed}
                    onChange={(e) => setConfig({ ...config, seed: e.target.value })}
                    className="clay-input flex-1 px-3.5 py-2.5 font-mono text-sm"
                  />
                  <button 
                    type="button"
                    onClick={() => {
                      const newSeed = Math.random().toString(36).substring(2, 10);
                      setConfig({ ...config, seed: newSeed });
                      success('Nueva semilla criptográfica generada.');
                    }}
                    className="clay-btn-soft px-4 py-2 text-xs cursor-pointer"
                  >
                    Regenerar
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="clay-card p-5 sm:p-6">
            <h3 className="text-lg sm:text-xl font-extrabold text-[var(--text-main)] mb-2 flex items-center gap-2.5">
              <span className="clay-icon-circle w-9 h-9 shrink-0">
                <EyeOff className="w-4 h-4" />
              </span>
              Visibilidad y Privacidad
            </h3>
            <p className="text-xs sm:text-sm text-[#7C6E65] mb-4">
              Selecciona qué columnas mostrar en la animación y cuáles ofuscar públicamente con asteriscos (***).
            </p>

            {columns.length === 0 ? (
              <p className="text-sm text-[#A6978D] italic">No hay columnas cargadas. Sube un archivo en Participantes.</p>
            ) : (
              <div className="space-y-2.5">
                {columns.map(col => (
                  <div key={col} className="flex items-center justify-between p-3 bg-[#FAF6F3] border border-[#F0E6DF] rounded-2xl">
                    <span className="font-bold text-[var(--text-main)] text-sm">{col}</span>
                    <div className="flex gap-4">
                      <label className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-[#6B5D54]">
                        <input 
                          type="checkbox" 
                          checked={config.selectedColumns.includes(col)}
                          onChange={() => toggleColumn(col)}
                          className="rounded focus:ring-0"
                          style={{ accentColor: 'var(--color-primary)' }}
                        />
                        Mostrar
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer text-xs font-bold text-[#6B5D54]">
                        <input 
                          type="checkbox" 
                          checked={config.sensitiveColumns.includes(col)}
                          onChange={() => toggleSensitive(col)}
                          disabled={!config.selectedColumns.includes(col)}
                          className="rounded focus:ring-0 disabled:opacity-50"
                          style={{ accentColor: 'var(--color-primary)' }}
                        />
                        Ofuscar
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Col 2: Apariencia */}
        <div className="space-y-6">
          <div className="clay-card p-5 sm:p-6">
            <h3 className="text-lg sm:text-xl font-extrabold text-[var(--text-main)] mb-4 flex items-center gap-2.5">
              <span className="clay-icon-circle w-9 h-9 shrink-0">
                <Palette className="w-4 h-4" />
              </span>
              Personalización Visual
            </h3>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#6B5D54] uppercase tracking-wider mb-1.5">Color Principal</label>
                  <div className="flex items-center gap-2">
                    <input 
                      type="color" 
                      value={customization.primaryColor}
                      onChange={(e) => setCustomization({ ...customization, primaryColor: e.target.value })}
                      className="w-10 h-10 rounded-2xl cursor-pointer border border-[#F0E6DF] p-0.5 bg-white shrink-0"
                    />
                    <input 
                      type="text" 
                      value={customization.primaryColor}
                      onChange={(e) => setCustomization({ ...customization, primaryColor: e.target.value })}
                      className="clay-input flex-1 min-w-0 px-3 py-2 text-xs font-mono font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#6B5D54] uppercase tracking-wider mb-1.5">Color Secundario</label>
                  <div className="flex items-center gap-2">
                    <input 
                      type="color" 
                      value={customization.secondaryColor}
                      onChange={(e) => setCustomization({ ...customization, secondaryColor: e.target.value })}
                      className="w-10 h-10 rounded-2xl cursor-pointer border border-[#F0E6DF] p-0.5 bg-white shrink-0"
                    />
                    <input 
                      type="text" 
                      value={customization.secondaryColor}
                      onChange={(e) => setCustomization({ ...customization, secondaryColor: e.target.value })}
                      className="clay-input flex-1 min-w-0 px-3 py-2 text-xs font-mono font-bold"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#6B5D54] uppercase tracking-wider mb-1.5">Fondo</label>
                  <div className="flex items-center gap-2">
                    <input 
                      type="color" 
                      value={customization.backgroundColor}
                      onChange={(e) => setCustomization({ ...customization, backgroundColor: e.target.value })}
                      className="w-10 h-10 rounded-2xl cursor-pointer border border-[#F0E6DF] p-0.5 bg-white shrink-0"
                    />
                    <input 
                      type="text" 
                      value={customization.backgroundColor}
                      onChange={(e) => setCustomization({ ...customization, backgroundColor: e.target.value })}
                      className="clay-input flex-1 min-w-0 px-3 py-2 text-xs font-mono font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#6B5D54] uppercase tracking-wider mb-1.5">Texto Principal</label>
                  <div className="flex items-center gap-2">
                    <input 
                      type="color" 
                      value={customization.textColor}
                      onChange={(e) => setCustomization({ ...customization, textColor: e.target.value })}
                      className="w-10 h-10 rounded-2xl cursor-pointer border border-[#F0E6DF] p-0.5 bg-white shrink-0"
                    />
                    <input 
                      type="text" 
                      value={customization.textColor}
                      onChange={(e) => setCustomization({ ...customization, textColor: e.target.value })}
                      className="clay-input flex-1 min-w-0 px-3 py-2 text-xs font-mono font-bold"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#6B5D54] uppercase tracking-wider mb-1.5 flex items-center gap-2">
                  <Type className="w-3.5 h-3.5 text-[#A6978D]" />
                  Tipografía
                </label>
                <select 
                  value={customization.fontFamily}
                  onChange={(e) => setCustomization({ ...customization, fontFamily: e.target.value })}
                  className="clay-input w-full px-3.5 py-2.5 font-semibold text-sm cursor-pointer"
                >
                  <option value="'Plus Jakarta Sans', 'Baloo 2', 'Nunito', system-ui, sans-serif">Plus Jakarta Sans (Friendly SaaS - Recomendada)</option>
                  <option value="'Baloo 2', 'Nunito', cursive, sans-serif">Baloo 2 (Suave y Redondeada)</option>
                  <option value="'Nunito', 'Plus Jakarta Sans', sans-serif">Nunito (Amigable y Moderna)</option>
                  <option value="Inter, sans-serif">Inter (Moderna y Limpia)</option>
                  <option value="Poppins, sans-serif">Poppins (Elegante y Redondeada)</option>
                  <option value="sans-serif">Sans-Serif del Sistema</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#6B5D54] uppercase tracking-wider mb-1.5 flex items-center gap-2">
                  <ImageIcon className="w-3.5 h-3.5 text-[#A6978D]" />
                  Logotipo de la Marca (se aplica también al Boleto Digital)
                </label>
                <div className="space-y-2">
                  <input 
                    type="text" 
                    placeholder="https://ejemplo.com/logo.png"
                    value={customization.logoUrl || ''}
                    onChange={(e) => setCustomization({ ...customization, logoUrl: e.target.value || null })}
                    className="clay-input w-full px-3.5 py-2.5 text-sm"
                  />
                  <input 
                    type="file" 
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const reader = new FileReader();
                        reader.onload = (event) => {
                          setCustomization({ ...customization, logoUrl: event.target?.result as string });
                          success('Logotipo cargado correctamente.');
                        };
                        reader.readAsDataURL(file);
                      }
                    }}
                    className="w-full text-xs text-[#7C6E65] file:mr-3 file:py-2 file:px-4 file:rounded-full file:border file:border-[#F0E6DF] file:text-xs file:font-bold file:bg-[#FAF6F3] file:text-[var(--text-main)] hover:file:bg-white cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Security & Maintenance Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
        {/* Cambiar Contraseña */}
        <div className="clay-card p-5 sm:p-6">
          <h3 className="text-lg sm:text-xl font-extrabold text-[var(--text-main)] mb-2 flex items-center gap-2.5">
            <span className="clay-icon-circle w-9 h-9 shrink-0">
              <KeyRound className="w-4 h-4" />
            </span>
            Seguridad y Acceso
          </h3>
          <p className="text-xs sm:text-sm text-[#7C6E65] mb-5">
            Actualiza la contraseña de tu cuenta administradora ({userEmail || 'admin@vidacplus.com'}).
          </p>

          <form onSubmit={handleUpdatePassword} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-[#6B5D54] mb-1.5 uppercase tracking-wider">
                  Nueva Contraseña
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="clay-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#6B5D54] mb-1.5 uppercase tracking-wider">
                  Confirmar Contraseña
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite la contraseña"
                  className="clay-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              className="clay-btn-primary px-5 py-2.5 text-sm cursor-pointer"
            >
              Guardar Nueva Contraseña
            </button>
          </form>
        </div>

        {/* Zona de Peligro: Borrar LocalStorage y Empezar de Nuevo */}
        <div className="clay-card p-5 sm:p-6 border-rose-200">
          <div className="flex items-center gap-2.5 mb-2">
            <span className="w-9 h-9 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <Trash2 className="w-4 h-4" />
            </span>
            <h3 className="text-lg sm:text-xl font-extrabold text-[var(--text-main)]">
              Reiniciar Almacenamiento Local
            </h3>
          </div>
          <p className="text-xs sm:text-sm text-[#7C6E65] mb-4 leading-relaxed">
            Borra permanentemente todo el almacenamiento del navegador (sorteos guardados, participantes, premios e historial de ganadores) para empezar desde cero con una base completamente limpia.
          </p>

          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 mb-5 text-xs text-rose-700 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Esta acción es destructiva y no se puede deshacer. Por seguridad, requerirá confirmar con tu contraseña de administrador.
            </span>
          </div>

          <button
            type="button"
            onClick={handleTriggerReset}
            className="flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm shadow-sm cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Borrar Todo y Empezar de Nuevo</span>
          </button>
        </div>
      </div>
    </div>
  );
}
