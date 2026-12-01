import React, { useState, useEffect } from 'react';
import { Save, Store, Globe, MessageSquare, CircleAlert, Loader2 } from 'lucide-react';
import { useT } from '../utils/i18n';
import { Card, CardContent, CardHeader, CardTitle } from './ui/Card';

// Interfaces
interface BusinessProfile {
  id?: number;
  businessName: string;
  businessType: string;
  keywords: string;
  website: string;
  responseGuidelines: string;
  defaultTone: string;
}

const BusinessProfilePage: React.FC = () => {
  const [profile, setProfile] = useState<BusinessProfile>({
    businessName: "",
    businessType: "",
    keywords: "",
    website: "",
    responseGuidelines: "",
    defaultTone: "professional"
  });
  const t = useT();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{type: 'success'|'error', text: string} | null>(null);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const response = await fetch('/api/business-profile');
        if (!response.ok) {
          return;
        }
        const data = await response.json();
        if (!data) return;

        setProfile({
          id: data.id,
          businessName: data.name || "",
          businessType: data.type || "",
          keywords: Array.isArray(data.keywords) ? data.keywords.join(", ") : "",
          website: data.website || "",
          responseGuidelines: data.responseGuidelines || "",
          defaultTone: data.brandTone || "professional",
        });
      } catch (error) {
        console.error("Error fetching profile", error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchProfile();
  }, []);

  const handleChange = (field: keyof BusinessProfile, value: string) => {
    setProfile(prev => ({ ...prev, [field]: value }));
    // Limpar mensagem ao editar
    if (message) setMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setMessage(null);

    if (!profile.businessName.trim()) {
        setMessage({ type: 'error', text: t('Escreva o nome do negócio.', 'Enter the business name.', 'Escriba el nombre del negocio.') });
        setIsSaving(false);
        return;
    }

    try {
        const payload = {
          name: profile.businessName.trim(),
          type: profile.businessType || null,
          website: profile.website.trim() || null,
          brandTone: profile.defaultTone,
          responseGuidelines: profile.responseGuidelines || null,
          keywords: profile.keywords
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean),
        };

        const response = await fetch('/api/business-profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body?.message || '');
        }

        setMessage({ type: 'success', text: t('Perfil guardado com sucesso!', 'Profile saved!', '¡Perfil guardado!') });
    } catch (error: any) {
        setMessage({ type: 'error', text: error?.message || t('Não foi possível guardar o perfil. Tente outra vez.', 'Could not save the profile. Please try again.', 'No se pudo guardar el perfil. Inténtelo de nuevo.') });
    } finally {
        setIsSaving(false);
    }
  };

  if (isLoading) {
      return (
        <div className="flex flex-col items-center justify-center h-64 text-slate-500">
            <Loader2 className="animate-spin w-8 h-8 mb-4 text-brand-600" />
            <p>{t('A carregar perfil…', 'Loading profile…', 'Cargando perfil…')}</p>
        </div>
      );
  }

  return (
    <div className="space-y-6 animate-fade-in pb-10">
        <div>
            <h2 className="text-2xl font-bold text-slate-800 dark:text-white">{t('Perfil do negócio', 'Business profile', 'Perfil del negocio')}</h2>
            <p className="text-slate-500 dark:text-slate-400">{t('Personalize a IA com os detalhes da sua empresa para respostas mais precisas.', 'Tailor the AI with your company details for more accurate replies.', 'Personalice la IA con los datos de su empresa para respuestas más precisas.')}</p>
        </div>

        <form onSubmit={handleSubmit}>
            <Card className="border-0 shadow-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <CardHeader className="border-b border-slate-100 dark:border-slate-800 pb-4">
                    <div className="flex items-center gap-2">
                        <Store className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                        <CardTitle className="text-lg">{t('Informações gerais', 'General information', 'Información general')}</CardTitle>
                    </div>
                </CardHeader>
                <CardContent className="p-6 space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <label htmlFor="businesspr-131" className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('Nome do negócio', 'Business name', 'Nombre del negocio')} *</label>
                            <input id="businesspr-131" 
                                type="text" 
                                value={profile.businessName}
                                onChange={(e) => handleChange('businessName', e.target.value)}
                                placeholder={t('Ex.: Restaurante O Pescador', 'E.g.: O Pescador Restaurant', 'Ej.: Restaurante O Pescador')}
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-colors"
                                required
                            />
                        </div>
                        <div className="space-y-2">
                            <label htmlFor="businesspr-142" className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('Tipo de negócio', 'Business type', 'Tipo de negocio')}</label>
                            <select id="businesspr-142" 
                                value={profile.businessType}
                                onChange={(e) => handleChange('businessType', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-colors"
                            >
                                <option value="">{t('Selecione o tipo', 'Select the type', 'Seleccione el tipo')}</option>
                                <option value="restaurant">{t('Restaurante', 'Restaurant', 'Restaurante')}</option>
                                <option value="hotel">{t('Hotelaria', 'Hospitality', 'Hostelería')}</option>
                                <option value="retail">{t('Retalho', 'Retail', 'Comercio')}</option>
                                <option value="service">{t('Serviços', 'Services', 'Servicios')}</option>
                                <option value="health">{t('Saúde', 'Health', 'Salud')}</option>
                                <option value="beauty">{t('Beleza e bem-estar', 'Beauty & wellness', 'Belleza y bienestar')}</option>
                                <option value="real-estate">{t('Imobiliária', 'Real estate', 'Inmobiliaria')}</option>
                                <option value="other">{t('Outro', 'Other', 'Otro')}</option>
                            </select>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label htmlFor="businesspr-162" className="text-sm font-medium text-slate-700 dark:text-slate-300">Website</label>
                        <div className="relative">
                            <Globe className="absolute left-3 top-2.5 w-4 h-4 text-slate-500" />
                            <input id="businesspr-162" 
                                type="url" 
                                value={profile.website}
                                onChange={(e) => handleChange('website', e.target.value)}
                                placeholder={t('https://www.oseunegocio.pt', 'https://www.yourbusiness.com', 'https://www.sunegocio.es')}
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-10 p-2.5 text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-colors"
                            />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label htmlFor="businesspr-176" className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('Palavras-chave', 'Keywords', 'Palabras clave')}</label>
                        <textarea id="businesspr-176" 
                            value={profile.keywords}
                            onChange={(e) => handleChange('keywords', e.target.value)}
                            placeholder={t('Ex.: restaurante familiar, peixe fresco, Lisboa centro', 'E.g.: family restaurant, fresh fish, central Lisbon', 'Ej.: restaurante familiar, pescado fresco, centro de Lisboa')}
                            rows={3}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 text-sm focus:ring-2 focus:ring-indigo-500 outline-none resize-none transition-colors"
                        />
                    </div>
                </CardContent>
            </Card>

            <Card className="mt-6 border-0 shadow-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <CardHeader className="border-b border-slate-100 dark:border-slate-800 pb-4">
                    <div className="flex items-center gap-2">
                        <MessageSquare className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                        <CardTitle className="text-lg">{t('Preferências de resposta', 'Reply preferences', 'Preferencias de respuesta')}</CardTitle>
                    </div>
                </CardHeader>
                <CardContent className="p-6 space-y-6">
                    <div className="space-y-2">
                        <label htmlFor="businesspr-197" className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('Diretrizes de resposta', 'Reply guidelines', 'Pautas de respuesta')}</label>
                        <textarea id="businesspr-197" 
                            value={profile.responseGuidelines}
                            onChange={(e) => handleChange('responseGuidelines', e.target.value)}
                            placeholder={t('Instruções específicas para a IA (ex.: mencionar sempre o número de telefone para reservas, assinar como «A Gerência», evitar certas palavras…)', 'Specific instructions for the AI (e.g.: always mention the booking phone number, sign as «The Management», avoid certain words…)', 'Instrucciones específicas para la IA (ej.: mencionar siempre el teléfono de reservas, firmar como «La Gerencia», evitar ciertas palabras…)')}
                            rows={4}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 text-sm focus:ring-2 focus:ring-indigo-500 outline-none resize-none transition-colors"
                        />
                        <p className="text-xs text-slate-500 dark:text-slate-400">{t('Estas diretrizes serão usadas para instruir a IA em todas as respostas geradas.', 'These guidelines will instruct the AI in every generated reply.', 'Estas pautas se usarán para instruir a la IA en todas las respuestas generadas.')}</p>
                    </div>

                    <div className="space-y-2">
                        <label htmlFor="businesspr-209" className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('Tom padrão', 'Default tone', 'Tono por defecto')}</label>
                        <select id="businesspr-209" 
                            value={profile.defaultTone}
                            onChange={(e) => handleChange('defaultTone', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5 text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-colors"
                        >
                            <option value="professional">{t('Profissional', 'Professional', 'Profesional')}</option>
                            <option value="friendly">{t('Amigável', 'Friendly', 'Amable')}</option>
                            <option value="casual">{t('Informal', 'Casual', 'Informal')}</option>
                            <option value="grateful">{t('Agradecido', 'Grateful', 'Agradecido')}</option>
                            <option value="witty">{t('Bem-humorado', 'Witty', 'Con humor')}</option>
                        </select>
                    </div>
                </CardContent>
            </Card>

            <div className="mt-6 bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-900 rounded-lg p-4 flex items-start gap-3">
                <CircleAlert className="w-5 h-5 text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
                <div className="text-sm text-blue-800 dark:text-blue-300">
                    <p className="font-medium mb-1">{t('Porquê configurar o perfil?', 'Why set up the profile?', '¿Por qué configurar el perfil?')}</p>
                    <ul className="list-disc list-inside space-y-1 text-xs opacity-90">
                        <li>{t('Respostas mais personalizadas e relevantes', 'More personal and relevant replies', 'Respuestas más personalizadas y relevantes')}</li>
                        <li>{t('Manter voz da marca consistente', 'Keep a consistent brand voice', 'Mantener una voz de marca coherente')}</li>
                        <li>{t('Melhorar contexto com palavras-chave do negócio', 'Better context with business keywords', 'Mejor contexto con palabras clave del negocio')}</li>
                    </ul>
                </div>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                {message && (
                    <div className={`w-full sm:w-auto text-sm px-4 py-2 rounded-lg flex items-center gap-2 ${message.type === 'success' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300' : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300'}`}>
                        {message.text}
                    </div>
                )}
                <div className="flex-1 hidden sm:block"></div>
                <button 
                    type="submit" 
                    disabled={isSaving}
                    className="w-full sm:w-auto flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2.5 rounded-lg font-medium transition-colors shadow-sm disabled:opacity-70 disabled:cursor-not-allowed"
                >
                    {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    {t('Guardar perfil', 'Save profile', 'Guardar perfil')}
                </button>
            </div>
        </form>
    </div>
  );
};

export default BusinessProfilePage;