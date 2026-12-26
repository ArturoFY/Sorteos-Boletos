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
    <div className="w-full space-y-8 pb-12">
      <div>
        <h2 className="text-3xl font-bold text-gray-800">Configuración</h2>
        <p className="text-gray-500 mt-1">Personaliza la seguridad, apariencia visual y los parámetros del sorteo.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Col 1: Sorteo y Columnas */}
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
            <h3 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2">
              <Hash className="w-5 h-5" style={{ color: customization.primaryColor }} />
              Parámetros del Sorteo
            </h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Intento Ganador (N-ésimo intento)
                </label>
                <p className="text-xs text-gray-500 mb-2">
                  Define qué intento será el ganador definitivo (ej: 1 para el primero, 3 para "el tercero gana").
                </p>
                <input 
                  type="number" 
                  min="1" 
                  max="10"
                  value={config.winningAttempt}
                  onChange={(e) => setConfig({ ...config, winningAttempt: parseInt(e.target.value) || 1 })}
                  className="w-full p-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-opacity-50 outline-none"
                  style={{ '--tw-ring-color': customization.primaryColor } as React.CSSProperties}
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Semilla Aleatoria de Cifrado
                </label>
                <div className="flex gap-2">
                  <input 
                    type="text" 
                    value={config.seed}
                    onChange={(e) => setConfig({ ...config, seed: e.target.value })}
                    className="flex-1 p-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-opacity-50 outline-none font-mono text-sm"
                    style={{ '--tw-ring-color': customization.primaryColor } as React.CSSProperties}
                  />
                  <button 
                    onClick={() => {
                      const newSeed = Math.random().toString(36).substring(2, 10);
                      setConfig({ ...config, seed: newSeed });
                      success('Nueva semilla criptográfica generada.');
                    }}
                    className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-medium text-sm transition-colors"
                  >
                    Regenerar
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
            <h3 className="text-xl font-bold text-gray-800 mb-2 flex items-center gap-2">
              <EyeOff className="w-5 h-5" style={{ color: customization.primaryColor }} />
              Visibilidad y Privacidad
            </h3>
            <p className="text-sm text-gray-500 mb-4">
              Selecciona qué columnas mostrar en la animación y cuáles ofuscar públicamente con asteriscos (***).
            </p>

            {columns.length === 0 ? (
              <p className="text-sm text-gray-400 italic">No hay columnas cargadas. Sube un archivo en Participantes.</p>
            ) : (
              <div className="space-y-3">
                {columns.map(col => (
                  <div key={col} className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
                    <span className="font-medium text-gray-700 text-sm">{col}</span>
                    <div className="flex gap-4">
                      <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-gray-600">
                        <input 
                          type="checkbox" 
                          checked={config.selectedColumns.includes(col)}
                          onChange={() => toggleColumn(col)}
                          className="rounded text-indigo-600 focus:ring-0"
                        />
                        Mostrar
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-gray-600">
                        <input 
                          type="checkbox" 
                          checked={config.sensitiveColumns.includes(col)}
                          onChange={() => toggleSensitive(col)}
                          disabled={!config.selectedColumns.includes(col)}
                          className="rounded text-indigo-600 focus:ring-0 disabled:opacity-50"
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
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
            <h3 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2">
              <Palette className="w-5 h-5" style={{ color: customization.primaryColor }} />
              Personalización Visual
            </h3>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Color Principal</label>
                  <div className="flex items-center gap-2">
                    <input 
                      type="color" 
                      value={customization.primaryColor}
                      onChange={(e) => setCustomization({ ...customization, primaryColor: e.target.value })}
                      className="w-10 h-10 rounded-xl cursor-pointer border-0 p-0"
                    />
                    <input 
                      type="text" 
                      value={customization.primaryColor}
                      onChange={(e) => setCustomization({ ...customization, primaryColor: e.target.value })}
                      className="flex-1 p-2 rounded-xl border border-gray-200 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Color Secundario</label>
                  <div className="flex items-center gap-2">
                    <input 
                      type="color" 
                      value={customization.secondaryColor}
                      onChange={(e) => setCustomization({ ...customization, secondaryColor: e.target.value })}
                      className="w-10 h-10 rounded-xl cursor-pointer border-0 p-0"
                    />
                    <input 
                      type="text" 
                      value={customization.secondaryColor}
                      onChange={(e) => setCustomization({ ...customization, secondaryColor: e.target.value })}
                      className="flex-1 p-2 rounded-xl border border-gray-200 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Fondo</label>
                  <div className="flex items-center gap-2">
                    <input 
                      type="color" 
                      value={customization.backgroundColor}
                      onChange={(e) => setCustomization({ ...customization, backgroundColor: e.target.value })}
                      className="w-10 h-10 rounded-xl cursor-pointer border-0 p-0"
                    />
                    <input 
                      type="text" 
                      value={customization.backgroundColor}
                      onChange={(e) => setCustomization({ ...customization, backgroundColor: e.target.value })}
                      className="flex-1 p-2 rounded-xl border border-gray-200 text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">Texto Principal</label>
                  <div className="flex items-center gap-2">
                    <input 
                      type="color" 
                      value={customization.textColor}
                      onChange={(e) => setCustomization({ ...customization, textColor: e.target.value })}
                      className="w-10 h-10 rounded-xl cursor-pointer border-0 p-0"
                    />
                    <input 
                      type="text" 
                      value={customization.textColor}
                      onChange={(e) => setCustomization({ ...customization, textColor: e.target.value })}
                      className="flex-1 p-2 rounded-xl border border-gray-200 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1 flex items-center gap-2">
                  <Type className="w-4 h-4 text-gray-400" />
                  Tipografía
                </label>
                <select 
                  value={customization.fontFamily}
                  onChange={(e) => setCustomization({ ...customization, fontFamily: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-opacity-50 outline-none font-medium"
                  style={{ '--tw-ring-color': customization.primaryColor } as React.CSSProperties}
                >
                  <option value="'Baloo 2', 'Baloo', cursive, sans-serif">Baloo (Baloo Regular y Bold - Recomendada)</option>
                  <option value="Inter, sans-serif">Inter (Moderna y Limpia)</option>
                  <option value="Roboto, sans-serif">Roboto (Clásica y Neutra)</option>
                  <option value="Montserrat, sans-serif">Montserrat (Geométrica)</option>
                  <option value="Poppins, sans-serif">Poppins (Elegante y Redondeada)</option>
                  <option value="sans-serif">Sans-Serif del Sistema</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1 flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-gray-400" />
                  Logotipo de la Marca (URL o Archivo)
                </label>
                <div className="space-y-2">
                  <input 
                    type="text" 
                    placeholder="https://ejemplo.com/logo.png"
                    value={customization.logoUrl || ''}
                    onChange={(e) => setCustomization({ ...customization, logoUrl: e.target.value || null })}
                    className="w-full p-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-opacity-50 outline-none text-sm"
                    style={{ '--tw-ring-color': customization.primaryColor } as React.CSSProperties}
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
                    className="w-full text-xs text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-gray-100 file:text-gray-700 hover:file:bg-gray-200 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Security & Maintenance Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-4">
        {/* Cambiar Contraseña */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
          <h3 className="text-xl font-bold text-gray-800 mb-2 flex items-center gap-2">
            <KeyRound className="w-5 h-5" style={{ color: customization.primaryColor }} />
            Seguridad y Acceso
          </h3>
          <p className="text-sm text-gray-500 mb-6">
            Actualiza la contraseña de tu cuenta administradora ({userEmail || 'admin@vidacplus.com'}).
          </p>

          <form onSubmit={handleUpdatePassword} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase">
                  Nueva Contraseña
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full p-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-opacity-50 outline-none text-sm"
                  style={{ '--tw-ring-color': customization.primaryColor } as React.CSSProperties}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase">
                  Confirmar Contraseña
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite la contraseña"
                  className="w-full p-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-opacity-50 outline-none text-sm"
                  style={{ '--tw-ring-color': customization.primaryColor } as React.CSSProperties}
                />
              </div>
            </div>

            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl text-white font-medium text-sm shadow-sm transition-all hover:opacity-95 active:scale-95"
              style={{ backgroundColor: customization.primaryColor }}
            >
              Guardar Nueva Contraseña
            </button>
          </form>
        </div>

        {/* Zona de Peligro: Borrar LocalStorage y Empezar de Nuevo */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-red-100">
          <div className="flex items-center gap-2 text-red-600 mb-2">
            <Trash2 className="w-5 h-5" />
            <h3 className="text-xl font-bold text-gray-800">
              Reiniciar Almacenamiento Local
            </h3>
          </div>
          <p className="text-sm text-gray-500 mb-4 leading-relaxed">
            Borra permanentemente todo el almacenamiento del navegador (sorteos guardados, participantes, premios e historial de ganadores) para empezar desde cero con una base completamente limpia.
          </p>

          <div className="p-4 rounded-xl bg-red-50 border border-red-100 mb-5 text-xs text-red-700 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Esta acción es destructiva y no se puede deshacer. Por seguridad, requerirá confirmar con tu contraseña de administrador.
            </span>
          </div>

          <button
            type="button"
            onClick={handleTriggerReset}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm shadow-sm transition-transform active:scale-95"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Borrar Todo y Empezar de Nuevo</span>
          </button>
        </div>
      </div>
    </div>
  );
}
