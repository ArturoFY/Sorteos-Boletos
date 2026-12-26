import React, { useState } from 'react';
import { Settings, Save, RotateCcw, X, Upload } from 'lucide-react';
import { DEFAULT_TICKET_CONFIG, TicketConfig } from '../../types/ticket';

interface TicketSettingsModalProps {
  config: TicketConfig;
  isOpen: boolean;
  onClose: () => void;
  onSaveConfig: (newConfig: TicketConfig) => void;
}

export const TicketSettingsModal: React.FC<TicketSettingsModalProps> = ({
  config,
  isOpen,
  onClose,
  onSaveConfig,
}) => {
  const [formData, setFormData] = useState<TicketConfig>(config);
  const [activeTab, setActiveTab] = useState<'numbering' | 'event' | 'template'>('numbering');

  if (!isOpen) return null;

  const handleTextChange = (field: keyof TicketConfig, value: unknown) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result as string;
        setFormData((prev) => ({
          ...prev,
          customBackgroundImage: result,
          useCustomBackground: true,
        }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSave = () => {
    onSaveConfig(formData);
    onClose();
  };

  const handleReset = () => {
    if (window.confirm('¿Deseas restaurar la configuración original?')) {
      setFormData(DEFAULT_TICKET_CONFIG);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white border border-amber-300 rounded-2xl max-w-2xl w-full shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-amber-100 bg-amber-50/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-[#ffb700]/20 border border-amber-300 text-amber-900 rounded-xl">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-amber-950">Configuración del Sorteo</h3>
              <p className="text-xs text-amber-800">Personaliza la numeración, premios e información</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-lg hover:bg-amber-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs Bar */}
        <div className="flex border-b border-amber-100 bg-amber-50/30 px-4 gap-2 overflow-x-auto">
          <button
            onClick={() => setActiveTab('numbering')}
            className={`py-3 px-3 text-xs font-bold border-b-2 transition whitespace-nowrap cursor-pointer ${
              activeTab === 'numbering'
                ? 'border-[#ffb700] text-amber-950'
                : 'border-transparent text-amber-800 hover:text-amber-950'
            }`}
          >
            Numeración y Correlativo
          </button>
          <button
            onClick={() => setActiveTab('event')}
            className={`py-3 px-3 text-xs font-bold border-b-2 transition whitespace-nowrap cursor-pointer ${
              activeTab === 'event'
                ? 'border-[#ffb700] text-amber-950'
                : 'border-transparent text-amber-800 hover:text-amber-950'
            }`}
          >
            Premios e Información
          </button>
          <button
            onClick={() => setActiveTab('template')}
            className={`py-3 px-3 text-xs font-bold border-b-2 transition whitespace-nowrap cursor-pointer ${
              activeTab === 'template'
                ? 'border-[#ffb700] text-amber-950'
                : 'border-transparent text-amber-800 hover:text-amber-950'
            }`}
          >
            Plantilla Personalizada
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 text-xs text-amber-950">
          {/* Tab 1: Numbering */}
          {activeTab === 'numbering' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-amber-950 mb-1">
                    Próximo Número a Emitir
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={formData.nextNumber}
                    onChange={(e) => handleTextChange('nextNumber', parseInt(e.target.value, 10) || 1)}
                    className="w-full bg-[#fffdfa] border border-amber-200 rounded-xl px-3 py-2 text-amber-950 font-mono text-sm outline-none focus:border-[#ffb700]"
                  />
                  <p className="text-[11px] text-amber-800/80 mt-1">
                    El número correlativo avanzará consecutivamente desde este valor.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-amber-950 mb-1">
                    Cantidad de Dígitos
                  </label>
                  <select
                    value={formData.numberPadding}
                    onChange={(e) => handleTextChange('numberPadding', parseInt(e.target.value, 10))}
                    className="w-full bg-[#fffdfa] border border-amber-200 rounded-xl px-3 py-2 text-amber-950 text-xs outline-none focus:border-[#ffb700]"
                  >
                    <option value={4}>4 dígitos (ej: 0001)</option>
                    <option value={3}>3 dígitos (ej: 001)</option>
                    <option value={5}>5 dígitos (ej: 00001)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-amber-950 mb-1">
                  Prefijo del Boleto
                </label>
                <input
                  type="text"
                  value={formData.numberPrefix}
                  onChange={(e) => handleTextChange('numberPrefix', e.target.value)}
                  placeholder="№ "
                  className="w-full bg-[#fffdfa] border border-amber-200 rounded-xl px-3 py-2 text-amber-950 font-mono text-sm outline-none focus:border-[#ffb700]"
                />
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 flex items-center justify-between">
                <span className="text-amber-800 font-medium">Ejemplo de visualización:</span>
                <span className="text-base font-black text-[#b45309] font-mono">
                  {formData.numberPrefix}
                  {String(formData.nextNumber).padStart(formData.numberPadding, '0')}
                </span>
              </div>
            </div>
          )}

          {/* Tab 2: Event */}
          {activeTab === 'event' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-amber-950 mb-1">
                    Título del Evento
                  </label>
                  <input
                    type="text"
                    value={formData.eventTitle}
                    onChange={(e) => handleTextChange('eventTitle', e.target.value)}
                    className="w-full bg-[#fffdfa] border border-amber-200 rounded-xl px-3 py-2 text-amber-950 outline-none focus:border-[#ffb700]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-amber-950 mb-1">
                    Nombre de la Empresa
                  </label>
                  <input
                    type="text"
                    value={formData.companyName}
                    onChange={(e) => handleTextChange('companyName', e.target.value)}
                    className="w-full bg-[#fffdfa] border border-amber-200 rounded-xl px-3 py-2 text-amber-950 outline-none focus:border-[#ffb700]"
                  />
                </div>
              </div>

              {/* Prizes */}
              <div className="space-y-2 pt-1">
                <h4 className="text-xs font-black text-amber-900">Premios del Sorteo:</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <span className="text-[11px] text-amber-800 block mb-0.5 font-bold">1er Premio</span>
                    <input
                      type="text"
                      value={formData.firstPrize}
                      onChange={(e) => handleTextChange('firstPrize', e.target.value)}
                      className="w-full bg-[#fffdfa] border border-amber-200 rounded-lg px-2.5 py-1.5 text-xs text-amber-950 outline-none"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-amber-800 block mb-0.5 font-bold">2do Premio</span>
                    <input
                      type="text"
                      value={formData.secondPrize}
                      onChange={(e) => handleTextChange('secondPrize', e.target.value)}
                      className="w-full bg-[#fffdfa] border border-amber-200 rounded-lg px-2.5 py-1.5 text-xs text-amber-950 outline-none"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-amber-800 block mb-0.5 font-bold">3er Premio</span>
                    <input
                      type="text"
                      value={formData.thirdPrize}
                      onChange={(e) => handleTextChange('thirdPrize', e.target.value)}
                      className="w-full bg-[#fffdfa] border border-amber-200 rounded-lg px-2.5 py-1.5 text-xs text-amber-950 outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Date & Time */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-bold text-amber-950 mb-1">
                    Fecha del Sorteo
                  </label>
                  <input
                    type="text"
                    value={formData.eventDate}
                    onChange={(e) => handleTextChange('eventDate', e.target.value)}
                    className="w-full bg-[#fffdfa] border border-amber-200 rounded-xl px-3 py-2 text-amber-950 text-xs outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-amber-950 mb-1">
                    Hora del Sorteo
                  </label>
                  <input
                    type="text"
                    value={formData.eventTime}
                    onChange={(e) => handleTextChange('eventTime', e.target.value)}
                    className="w-full bg-[#fffdfa] border border-amber-200 rounded-xl px-3 py-2 text-amber-950 text-xs outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: Template */}
          {activeTab === 'template' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-amber-950 text-xs">
                  <input
                    type="checkbox"
                    checked={formData.useCustomBackground}
                    onChange={(e) => handleTextChange('useCustomBackground', e.target.checked)}
                    className="w-4 h-4 rounded text-[#ffb700]"
                  />
                  <span>Activar fondo de imagen personalizado</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-bold text-amber-950 mb-1">
                  Subir archivo de imagen (TICKET.jpeg / PNG)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="w-full bg-[#fffdfa] border border-amber-200 rounded-xl p-2 text-xs text-amber-900 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#ffb700] file:text-amber-950 cursor-pointer"
                />
              </div>

              {formData.customBackgroundImage && (
                <div className="mt-2 p-2 bg-amber-50 rounded-xl border border-amber-200">
                  <span className="text-[11px] text-amber-800 block mb-1 font-bold">Fondo cargado:</span>
                  <img
                    src={formData.customBackgroundImage}
                    alt="Fondo personalizado"
                    className="max-h-36 rounded border border-amber-200 object-contain mx-auto"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-t border-amber-100 bg-amber-50/50">
          <button
            type="button"
            onClick={handleReset}
            className="text-xs text-amber-800 hover:text-amber-950 font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Predeterminados</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 bg-[#ffb700] hover:bg-[#f5a800] text-amber-950 rounded-xl text-xs font-black transition flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Guardar</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
