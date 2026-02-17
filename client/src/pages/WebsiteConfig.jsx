import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Save, ExternalLink, Palette, Layout, Type, Plus, Trash2, Sparkles, Image } from 'lucide-react';

const blockPlacementOptions = [
  { value: 'deals', label: 'Deals' },
  { value: 'about', label: 'Ueber mich' },
  { value: 'giveaway', label: 'Giveaway' },
  { value: 'hunt', label: 'Hunt' },
  { value: 'contact', label: 'Kontakt' },
  { value: 'content', label: 'Eigene Inhalte' }
];

const sectionStyleKeys = ['deals', 'about', 'giveaway', 'hunt', 'contact', 'content'];

const defaultSectionStyles = sectionStyleKeys.reduce((acc, key) => {
  acc[key] = { bg: '#ffffff', text: '#0f172a' };
  return acc;
}, {});

const buildDefaultConfig = (userName = 'Dealforge') => ({
  main_color: '#3b82f6',
  accent_color: '#2563eb',
  background_color: '#F5F9FF',
  nav_color: '#FFFFFF',
  footer_color: '#0B0C10',
  background_type: 'color',
  background_image_url: '',
  background_video_url: '',
  enable_animations: 1,
  animation_preset: 'soft',
  section_styles: { ...defaultSectionStyles },
  show_nav: 1,
  sections: ['deals', 'about', 'contact'],
  show_footer: 1,
  footer_text: '© Dealforge',
  display_name: userName || 'Dealforge',
  about_text: 'Willkommen auf meiner Deal-Seite!',
  giveaway_text: 'Hier findest du aktuelle Giveaways und Teilnahmeinfos.',
  hunt_text: 'Hier laeuft die aktuelle Hunt mit allen wichtigen Details.',
  content_blocks: [],
  contact_email: '',
  show_deal_images: 1,
  is_active: 0
});

const normalizeConfig = (raw = {}) => ({
  ...raw,
  background_color: raw?.background_color || '#F5F9FF',
  nav_color: raw?.nav_color || '#FFFFFF',
  footer_color: raw?.footer_color || '#0B0C10',
  background_type: raw?.background_type || 'color',
  background_image_url: raw?.background_image_url || '',
  background_video_url: raw?.background_video_url || '',
  enable_animations: raw?.enable_animations === 0 ? 0 : 1,
  animation_preset: raw?.animation_preset || 'soft',
  section_styles: { ...defaultSectionStyles, ...(raw?.section_styles || {}) },
  sections: Array.isArray(raw?.sections) ? raw.sections : ['deals', 'about', 'contact'],
  content_blocks: Array.isArray(raw?.content_blocks)
    ? raw.content_blocks.map((block) => ({
        ...block,
        placement: block?.placement || 'content',
        bg_color: block?.bg_color || '#ffffff',
        text_color: block?.text_color || '#0f172a',
        animation: block?.animation || 'inherit'
      }))
    : []
});

const WebsiteConfig = () => {
  const { api, user } = useAuth();
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [createMessage, setCreateMessage] = useState('');
  const [publicUrl, setPublicUrl] = useState('');

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const res = await api.get('/website');
        setConfig(normalizeConfig(res.data));
      } catch (error) {
        console.error('Failed to fetch config', error);
      } finally {
        setLoading(false);
      }
    };
    fetchConfig();
  }, [api]);

  const persistAndRefresh = async (payload) => {
    await api.put('/website', payload);
    const refreshed = await api.get('/website');
    const normalized = normalizeConfig(refreshed.data);
    if (payload?.animation_preset && normalized.animation_preset !== payload.animation_preset) {
      alert('Animation-Preset wurde vom Server nicht uebernommen. Bitte Backend neu starten und erneut speichern.');
    }
    setConfig(normalizeConfig(refreshed.data));
  };

  const handleSave = async () => {
    setSaving(true);
    setCreateMessage('');
    try {
      await persistAndRefresh(config);
      alert('Einstellungen gespeichert!');
    } catch (error) {
      alert('Fehler beim Speichern');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateWebsite = async () => {
    if (!config || !user?.id) return;
    setCreating(true);
    setCreateMessage('');
    setPublicUrl('');
    try {
      const payload = { ...config, is_active: 1 };
      await persistAndRefresh(payload);
      const nextPublicUrl = `${window.location.origin}/w/${user.id}`;
      setPublicUrl(nextPublicUrl);
      setCreateMessage(`Website erstellt: ${nextPublicUrl}`);
    } catch (error) {
      setCreateMessage('Fehler beim Erstellen der Website.');
    } finally {
      setCreating(false);
    }
  };

  const handleResetToDefault = async () => {
    if (!window.confirm('Alle Einstellungen wirklich auf Standard zuruecksetzen?')) return;
    setResetting(true);
    setCreateMessage('');
    setPublicUrl('');
    try {
      const defaults = buildDefaultConfig(user?.name);
      await persistAndRefresh(defaults);
      alert('Standard-Einstellungen wurden wiederhergestellt.');
    } catch (error) {
      alert('Fehler beim Zuruecksetzen auf Standard.');
    } finally {
      setResetting(false);
    }
  };

  const toggleSection = (section) => {
    const newSections = config.sections.includes(section)
      ? config.sections.filter((s) => s !== section)
      : [...config.sections, section];
    setConfig({ ...config, sections: newSections });
  };

  const updateSectionStyle = (section, key, value) => {
    setConfig({
      ...config,
      section_styles: {
        ...(config.section_styles || {}),
        [section]: {
          ...(config.section_styles?.[section] || {}),
          [key]: value
        }
      }
    });
  };

  const addContentBlock = () => {
    const nextBlocks = [
      ...(config.content_blocks || []),
      {
        title: 'Neuer Block',
        text: 'Hier kannst du Inhalte eintragen.',
        placement: 'content',
        bg_color: '#ffffff',
        text_color: '#0f172a',
        animation: 'inherit'
      }
    ];
    setConfig({ ...config, content_blocks: nextBlocks });
  };

  const updateContentBlock = (index, key, value) => {
    const nextBlocks = [...(config.content_blocks || [])];
    nextBlocks[index] = { ...nextBlocks[index], [key]: value };
    setConfig({ ...config, content_blocks: nextBlocks });
  };

  const removeContentBlock = (index) => {
    const nextBlocks = (config.content_blocks || []).filter((_, i) => i !== index);
    setConfig({ ...config, content_blocks: nextBlocks });
  };

  if (loading) return <div className="p-8 text-gray-400">Laedt...</div>;

  return (
    <div className="p-8 space-y-8">
      <div className="flex justify-between items-end">
        <div>
          <h1 className="text-2xl font-bold text-white">Website Konfiguration</h1>
          <p className="text-gray-400 text-sm mt-1">Gestalte deine persoenliche Deal-Landingpage.</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={handleResetToDefault}
            disabled={resetting || saving || creating}
            className="bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-2 transition-all shadow-lg shadow-rose-600/20 disabled:opacity-50"
          >
            {resetting ? 'Setzt zurueck...' : 'Standard zuruecksetzen'}
          </button>
          <button
            onClick={handleCreateWebsite}
            disabled={creating || saving || !user?.id}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-2 transition-all shadow-lg shadow-emerald-600/20 disabled:opacity-50"
          >
            {creating ? 'Erstellt...' : 'Website erstellen'}
          </button>
          <a
            href={`/w/${user?.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-white/5 hover:bg-white/10 text-white px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-2 border border-white/10 transition-all"
          >
            <ExternalLink size={18} /> Vorschau
          </a>
          <button
            onClick={handleSave}
            disabled={saving}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-2 transition-all shadow-lg shadow-blue-600/20 disabled:opacity-50"
          >
            <Save size={18} /> {saving ? 'Speichert...' : 'Speichern'}
          </button>
        </div>
      </div>

      {createMessage && (
        <div className="bg-[#16181D] border border-white/10 rounded-xl px-4 py-3 text-sm text-gray-200 flex items-center justify-between gap-3">
          <span>{createMessage}</span>
          {publicUrl && (
            <a
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-2 transition-all"
            >
              <ExternalLink size={14} /> Website oeffnen
            </a>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="space-y-6">
          <div className="bg-[#16181D] border border-white/5 p-6 rounded-2xl">
            <div className="flex items-center gap-2 mb-6">
              <Palette className="text-blue-500" size={20} />
              <h2 className="text-lg font-bold text-white">Design & Farben</h2>
            </div>
            <div className="space-y-4">
              {[
                { key: 'main_color', label: 'Hauptfarbe' },
                { key: 'background_color', label: 'Hintergrundfarbe' },
                { key: 'nav_color', label: 'Navigationsfarbe' },
                { key: 'footer_color', label: 'Footerfarbe' }
              ].map((item) => (
                <div key={item.key}>
                  <label className="block text-sm font-medium text-gray-400 mb-1">{item.label}</label>
                  <div className="flex gap-3">
                    <input
                      type="color"
                      value={config[item.key]}
                      onChange={(e) => setConfig({ ...config, [item.key]: e.target.value })}
                      className="h-10 w-20 bg-transparent border-none cursor-pointer"
                    />
                    <input
                      type="text"
                      value={config[item.key]}
                      onChange={(e) => setConfig({ ...config, [item.key]: e.target.value })}
                      className="flex-1 bg-[#1F2229] border border-white/5 rounded-lg px-4 py-2 text-white font-mono text-sm uppercase"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#16181D] border border-white/5 p-6 rounded-2xl">
            <div className="flex items-center gap-2 mb-6">
              <Image className="text-blue-500" size={20} />
              <h2 className="text-lg font-bold text-white">Hintergrund & Animationen</h2>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-1">Hintergrund-Typ</label>
                <select
                  value={config.background_type}
                  onChange={(e) => setConfig({ ...config, background_type: e.target.value })}
                  className="w-full bg-[#1F2229] border border-white/5 rounded-lg px-4 py-2 text-white"
                >
                  <option value="color">Nur Farbe</option>
                  <option value="image">Eigenes Hintergrundbild</option>
                  <option value="video">Eigenes Hintergrundvideo</option>
                </select>
              </div>

              {config.background_type === 'image' && (
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-1">Bild-URL</label>
                  <input
                    type="text"
                    value={config.background_image_url || ''}
                    onChange={(e) => setConfig({ ...config, background_image_url: e.target.value })}
                    placeholder="https://.../background.jpg"
                    className="w-full bg-[#1F2229] border border-white/5 rounded-lg px-4 py-2 text-white"
                  />
                </div>
              )}

              {config.background_type === 'video' && (
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-1">Video-URL (mp4/webm)</label>
                  <input
                    type="text"
                    value={config.background_video_url || ''}
                    onChange={(e) => setConfig({ ...config, background_video_url: e.target.value })}
                    placeholder="https://.../background.mp4"
                    className="w-full bg-[#1F2229] border border-white/5 rounded-lg px-4 py-2 text-white"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-400 mb-1">Animations-Preset</label>
                <select
                  value={config.animation_preset}
                  onChange={(e) => setConfig({ ...config, animation_preset: e.target.value })}
                  className="w-full bg-[#1F2229] border border-white/5 rounded-lg px-4 py-2 text-white"
                >
                  <option value="soft">Soft</option>
                  <option value="dynamic">Dynamic</option>
                  <option value="minimal">Minimal</option>
                </select>
              </div>

              <label className="flex items-center justify-between p-3 bg-white/5 rounded-lg cursor-pointer hover:bg-white/10 transition-all">
                <span className="text-sm text-gray-300 font-medium">Animationen aktivieren</span>
                <input
                  type="checkbox"
                  checked={config.enable_animations === 1}
                  onChange={(e) => setConfig({ ...config, enable_animations: e.target.checked ? 1 : 0 })}
                  className="w-5 h-5 rounded border-white/10 bg-[#1F2229] text-blue-600"
                />
              </label>
            </div>
          </div>

          <div className="bg-[#16181D] border border-white/5 p-6 rounded-2xl">
            <div className="flex items-center gap-2 mb-6">
              <Type className="text-blue-500" size={20} />
              <h2 className="text-lg font-bold text-white">Inhalt & Texte</h2>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-1">Name / Markenname</label>
                <input type="text" value={config.display_name} onChange={(e) => setConfig({ ...config, display_name: e.target.value })} className="w-full bg-[#1F2229] border border-white/5 rounded-lg px-4 py-2 text-white" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-1">Ueber mich</label>
                <textarea value={config.about_text} onChange={(e) => setConfig({ ...config, about_text: e.target.value })} rows="3" className="w-full bg-[#1F2229] border border-white/5 rounded-lg px-4 py-2 text-white resize-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-1">Giveaway</label>
                <textarea value={config.giveaway_text || ''} onChange={(e) => setConfig({ ...config, giveaway_text: e.target.value })} rows="3" className="w-full bg-[#1F2229] border border-white/5 rounded-lg px-4 py-2 text-white resize-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-1">Hunt</label>
                <textarea value={config.hunt_text || ''} onChange={(e) => setConfig({ ...config, hunt_text: e.target.value })} rows="3" className="w-full bg-[#1F2229] border border-white/5 rounded-lg px-4 py-2 text-white resize-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-1">Kontakt E-Mail</label>
                <input type="email" value={config.contact_email || ''} onChange={(e) => setConfig({ ...config, contact_email: e.target.value })} className="w-full bg-[#1F2229] border border-white/5 rounded-lg px-4 py-2 text-white" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-1">Footer Text</label>
                <input type="text" value={config.footer_text} onChange={(e) => setConfig({ ...config, footer_text: e.target.value })} className="w-full bg-[#1F2229] border border-white/5 rounded-lg px-4 py-2 text-white" />
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-[#16181D] border border-white/5 p-6 rounded-2xl">
            <div className="flex items-center gap-2 mb-6">
              <Layout className="text-blue-500" size={20} />
              <h2 className="text-lg font-bold text-white">Struktur, Sichtbarkeit & Bereichsfarben</h2>
            </div>
            <div className="space-y-6">
              <div className="space-y-3">
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Bereiche</p>
                {['deals', 'about', 'giveaway', 'hunt', 'contact'].map((section) => (
                  <label key={section} className="flex items-center justify-between p-3 bg-white/5 rounded-lg cursor-pointer hover:bg-white/10 transition-all">
                    <span className="text-sm text-gray-300 font-medium capitalize">{section}</span>
                    <input type="checkbox" checked={config.sections.includes(section)} onChange={() => toggleSection(section)} className="w-5 h-5 rounded border-white/10 bg-[#1F2229] text-blue-600" />
                  </label>
                ))}
              </div>

              <div className="space-y-3">
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Bereichsfarben</p>
                {sectionStyleKeys.map((section) => (
                  <div key={section} className="bg-[#1F2229] border border-white/5 rounded-lg p-3 space-y-2">
                    <p className="text-xs font-bold text-gray-400 uppercase">{section}</p>
                    <div className="grid grid-cols-2 gap-2">
                      <input type="color" value={config.section_styles?.[section]?.bg || '#ffffff'} onChange={(e) => updateSectionStyle(section, 'bg', e.target.value)} className="h-9 w-full bg-transparent border-none cursor-pointer" />
                      <input type="color" value={config.section_styles?.[section]?.text || '#0f172a'} onChange={(e) => updateSectionStyle(section, 'text', e.target.value)} className="h-9 w-full bg-transparent border-none cursor-pointer" />
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs text-gray-500">
                      <span>Hintergrund</span>
                      <span>Text</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-3 pt-6 border-t border-white/5">
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Optionen</p>
                {[
                  { label: 'Navigation anzeigen', key: 'show_nav' },
                  { label: 'Footer anzeigen', key: 'show_footer' },
                  { label: 'Deal-Bilder anzeigen', key: 'show_deal_images' },
                  { label: 'Website aktiv', key: 'is_active' }
                ].map((item) => (
                  <label key={item.key} className="flex items-center justify-between p-3 bg-white/5 rounded-lg cursor-pointer hover:bg-white/10 transition-all">
                    <span className="text-sm text-gray-300 font-medium">{item.label}</span>
                    <input type="checkbox" checked={config[item.key] === 1} onChange={(e) => setConfig({ ...config, [item.key]: e.target.checked ? 1 : 0 })} className="w-5 h-5 rounded border-white/10 bg-[#1F2229] text-blue-600" />
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-[#16181D] border border-white/5 p-6 rounded-2xl">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-bold text-white">Inhalte bearbeiten</h2>
              <button onClick={addContentBlock} className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-2 transition-all">
                <Plus size={14} /> Block hinzufuegen
              </button>
            </div>

            <div className="space-y-4">
              {(config.content_blocks || []).length === 0 && <p className="text-sm text-gray-500">Noch keine Inhaltsbloecke vorhanden.</p>}

              {(config.content_blocks || []).map((block, index) => (
                <div key={index} className="bg-[#1F2229] border border-white/5 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Block {index + 1}</p>
                    <button onClick={() => removeContentBlock(index)} className="text-red-400 hover:text-red-300 p-1 rounded-md hover:bg-red-500/10 transition-colors" aria-label={`Block ${index + 1} entfernen`}>
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <input type="text" value={block.title || ''} onChange={(e) => updateContentBlock(index, 'title', e.target.value)} placeholder="Titel" className="w-full bg-[#16181D] border border-white/5 rounded-lg px-3 py-2 text-white" />
                  <textarea value={block.text || ''} onChange={(e) => updateContentBlock(index, 'text', e.target.value)} placeholder="Textinhalt" rows="3" className="w-full bg-[#16181D] border border-white/5 rounded-lg px-3 py-2 text-white resize-none" />

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Anzeigen auf</label>
                    <select value={block.placement || 'content'} onChange={(e) => updateContentBlock(index, 'placement', e.target.value)} className="w-full bg-[#16181D] border border-white/5 rounded-lg px-3 py-2 text-white">
                      {blockPlacementOptions.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Block Hintergrund</label>
                      <input type="color" value={block.bg_color || '#ffffff'} onChange={(e) => updateContentBlock(index, 'bg_color', e.target.value)} className="h-9 w-full bg-transparent border-none cursor-pointer" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Block Text</label>
                      <input type="color" value={block.text_color || '#0f172a'} onChange={(e) => updateContentBlock(index, 'text_color', e.target.value)} className="h-9 w-full bg-transparent border-none cursor-pointer" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Block Animation</label>
                    <select value={block.animation || 'inherit'} onChange={(e) => updateContentBlock(index, 'animation', e.target.value)} className="w-full bg-[#16181D] border border-white/5 rounded-lg px-3 py-2 text-white">
                      <option value="inherit">Global</option>
                      <option value="fade">Fade</option>
                      <option value="slide-up">Slide up</option>
                      <option value="zoom">Zoom</option>
                      <option value="none">Keine</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WebsiteConfig;
