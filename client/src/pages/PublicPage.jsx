import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { motion } from 'framer-motion';
import { Tag, Mail, User } from 'lucide-react';
import apiBaseUrl from '../lib/apiBaseUrl';

const sectionNames = ['deals', 'about', 'giveaway', 'hunt', 'contact', 'content'];

const getContrastText = (hex, light = '#f8fafc', dark = '#0f172a') => {
  const clean = (hex || '').replace('#', '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) return dark;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 140 ? dark : light;
};

const withAlpha = (hex, alpha = 0.3) => {
  const clean = (hex || '').replace('#', '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) return `rgba(59,130,246,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const normalizeSectionStyles = (styles = {}) => {
  const normalized = {};
  for (const key of sectionNames) {
    normalized[key] = {
      bg: styles?.[key]?.bg || '#ffffff',
      text: styles?.[key]?.text || '#0f172a'
    };
  }
  return normalized;
};

const animationTransition = (preset) => {
  if (preset === 'dynamic') return { duration: 0.6, type: 'spring', stiffness: 140, damping: 18 };
  if (preset === 'minimal') return { duration: 0.3 };
  return { duration: 0.45, ease: 'easeOut' };
};

const motionVariants = (type, enabled) => {
  if (!enabled || type === 'none') return { initial: false, whileInView: false };
  if (type === 'zoom') return { initial: { opacity: 0, scale: 0.96 }, whileInView: { opacity: 1, scale: 1 } };
  if (type === 'slide-up') return { initial: { opacity: 0, y: 22 }, whileInView: { opacity: 1, y: 0 } };
  return { initial: { opacity: 0 }, whileInView: { opacity: 1 } };
};

const PublicPage = () => {
  const { userId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await axios.get(`${apiBaseUrl}/website/public/${userId}`);
        setData(res.data);
      } catch (err) {
        const status = err?.response?.status;
        const message = err?.response?.data?.error;
        if (status === 404) setError('Seite nicht gefunden oder inaktiv.');
        else if (message) setError(`Fehler: ${message}`);
        else setError('Fehler beim Laden der Website.');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [userId]);

  if (loading) return <div className="min-h-screen bg-[#0B0C10] flex items-center justify-center text-white">Laedt...</div>;
  if (error) return <div className="min-h-screen bg-[#0B0C10] flex items-center justify-center text-white">{error}</div>;

  const { config, deals } = data;
  const sectionStyles = normalizeSectionStyles(config.section_styles || {});
  const contentBlocks = Array.isArray(config.content_blocks) ? config.content_blocks : [];
  const blocksFor = (placement) => contentBlocks.filter((block) => (block?.placement || 'content') === placement);
  const hasStandaloneContentBlocks = blocksFor('content').length > 0;

  const backgroundColor = config.background_color || '#F5F9FF';
  const navColor = config.nav_color || '#FFFFFF';
  const footerColor = config.footer_color || '#0B0C10';
  const navTextColor = getContrastText(navColor);
  const footerTextColor = getContrastText(footerColor);

  const animationsEnabled = config.enable_animations !== 0;
  const preset = config.animation_preset || 'soft';
  const transition = animationTransition(preset);

  const renderBlocks = (placement) => {
    const blocks = blocksFor(placement);
    if (blocks.length === 0) return null;

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-6">
        {blocks.map((block, index) => {
          const variant = motionVariants(block.animation === 'inherit' ? 'fade' : block.animation, animationsEnabled);
          return (
            <motion.article
              key={`${placement}-block-${index}`}
              initial={variant.initial}
              whileInView={variant.whileInView}
              viewport={{ once: true }}
              transition={transition}
              className="border rounded-2xl p-5"
              style={{
                backgroundColor: block.bg_color || sectionStyles[placement]?.bg || '#ffffff',
                color: block.text_color || sectionStyles[placement]?.text || '#0f172a',
                borderColor: 'rgba(148,163,184,0.25)'
              }}
            >
              <h3 className="text-xl font-bold mb-2">{block.title || `Block ${index + 1}`}</h3>
              <p className="whitespace-pre-wrap leading-relaxed">{block.text || ''}</p>
            </motion.article>
          );
        })}
      </div>
    );
  };

  return (
    <div className="min-h-screen font-sans selection:bg-blue-500/30 relative overflow-hidden" style={{ backgroundColor }}>
      {config.background_type === 'image' && config.background_image_url && (
        <div
          className="pointer-events-none absolute inset-0 -z-20 bg-center bg-cover"
          style={{ backgroundImage: `url(${config.background_image_url})` }}
        />
      )}
      {config.background_type === 'video' && config.background_video_url && (
        <video className="pointer-events-none absolute inset-0 -z-20 w-full h-full object-cover" autoPlay loop muted playsInline>
          <source src={config.background_video_url} />
        </video>
      )}

      <div className="pointer-events-none absolute inset-0 -z-10">
        <motion.div
          animate={animationsEnabled ? { x: [0, 34, -16, 0], y: [0, -28, 16, 0], opacity: [0.25, 0.4, 0.3, 0.25] } : { opacity: 0.25 }}
          transition={{ duration: preset === 'dynamic' ? 12 : 18, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-20 -left-24 w-[28rem] h-[28rem] rounded-full blur-3xl"
          style={{ background: `radial-gradient(circle, ${withAlpha(config.main_color, 0.35)} 0%, rgba(59,130,246,0) 72%)` }}
        />
      </div>

      {config.show_nav === 1 && (
        <nav className="border-b backdrop-blur-md sticky top-0 z-50" style={{ backgroundColor: navColor, color: navTextColor, borderColor: withAlpha(navTextColor, 0.15) }}>
          <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
            <div className="font-bold text-xl uppercase tracking-tighter">{config.display_name}</div>
            <div className="flex gap-6 text-sm font-medium">
              {config.sections.includes('deals') && <a href="#deals" className="opacity-80 hover:opacity-100 transition-opacity">Deals</a>}
              {config.sections.includes('about') && <a href="#about" className="opacity-80 hover:opacity-100 transition-opacity">Ueber mich</a>}
              {config.sections.includes('giveaway') && <a href="#giveaway" className="opacity-80 hover:opacity-100 transition-opacity">Giveaway</a>}
              {config.sections.includes('hunt') && <a href="#hunt" className="opacity-80 hover:opacity-100 transition-opacity">Hunt</a>}
              {hasStandaloneContentBlocks && <a href="#content" className="opacity-80 hover:opacity-100 transition-opacity">Inhalte</a>}
              {config.sections.includes('contact') && <a href="#contact" className="opacity-80 hover:opacity-100 transition-opacity">Kontakt</a>}
            </div>
          </div>
        </nav>
      )}

      <main className="max-w-5xl mx-auto px-6 py-12 space-y-24 text-[#0f172a]">
        <header className="py-12 text-center">
          <motion.h1 initial={animationsEnabled ? { opacity: 0, y: 18 } : false} animate={animationsEnabled ? { opacity: 1, y: 0 } : false} transition={transition} className="text-5xl lg:text-7xl font-black mb-6 tracking-tight leading-none">
            {config.display_name}<br />
            <span style={{ color: config.main_color }}>Exklusive Deals</span>
          </motion.h1>
          <p className="max-w-2xl mx-auto text-lg opacity-80">Sichere dir die besten Boni und exklusive Angebote direkt von mir.</p>
        </header>

        {config.sections.includes('deals') && (
          <section id="deals" className="scroll-mt-24 p-5 rounded-3xl" style={{ backgroundColor: sectionStyles.deals.bg, color: sectionStyles.deals.text }}>
            <h2 className="text-3xl font-bold mb-10 flex items-center gap-3"><Tag style={{ color: config.main_color }} /> Aktuelle Deals</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {deals.map((deal, idx) => (
                <motion.div key={deal.id} initial={animationsEnabled ? { opacity: 0, y: 20 } : false} whileInView={animationsEnabled ? { opacity: 1, y: 0 } : false} viewport={{ once: true }} transition={{ ...transition, delay: Math.min(idx * 0.08, 0.32) }} className="border rounded-2xl overflow-hidden shadow-lg" style={{ backgroundColor: withAlpha(sectionStyles.deals.bg, 0.85), borderColor: withAlpha(sectionStyles.deals.text, 0.18) }}>
                  {config.show_deal_images === 1 && deal.image && (
                    <div className="w-full overflow-hidden border-b" style={{ height: 'clamp(120px, 20vw, 180px)', borderColor: withAlpha(sectionStyles.deals.text, 0.15) }}>
                      <img src={deal.image} alt={deal.description} className="w-full h-full object-contain p-2" />
                    </div>
                  )}
                  <div className="p-5">
                    <h3 className="text-xl font-bold mb-3">{deal.description}</h3>
                    <div className="flex items-center gap-3 p-3 rounded-xl mb-5 border" style={{ borderColor: withAlpha(sectionStyles.deals.text, 0.18) }}>
                      <div className="flex-1">
                        <p className="text-[10px] uppercase tracking-[0.2em] mb-1 opacity-60">Promo Code</p>
                        <p className="text-lg font-mono font-black tracking-wider" style={{ color: config.main_color }}>{deal.code}</p>
                      </div>
                      <button onClick={() => { navigator.clipboard.writeText(deal.code); alert('Code kopiert!'); }} className="text-[11px] font-bold uppercase px-3 py-1.5 rounded-lg border" style={{ borderColor: withAlpha(sectionStyles.deals.text, 0.24) }}>Kopieren</button>
                    </div>
                    <a href={deal.link} target="_blank" rel="noopener noreferrer" className="block w-full text-center py-3 rounded-xl font-black text-base text-white" style={{ backgroundColor: config.main_color }}>Jetzt Deal sichern</a>
                  </div>
                </motion.div>
              ))}
            </div>
            {renderBlocks('deals')}
          </section>
        )}

        {config.sections.includes('about') && (
          <section id="about" className="scroll-mt-24 py-12 p-5 rounded-3xl" style={{ backgroundColor: sectionStyles.about.bg, color: sectionStyles.about.text }}>
            <div className="max-w-3xl mx-auto text-center space-y-6">
              <div className="inline-flex p-4 rounded-3xl border" style={{ borderColor: withAlpha(sectionStyles.about.text, 0.25) }}><User size={32} style={{ color: config.main_color }} /></div>
              <h2 className="text-3xl font-bold">Ueber mich</h2>
              <p className="text-lg leading-relaxed whitespace-pre-wrap opacity-85">{config.about_text}</p>
              {renderBlocks('about')}
            </div>
          </section>
        )}

        {config.sections.includes('giveaway') && (
          <section id="giveaway" className="scroll-mt-24 py-12 p-5 rounded-3xl" style={{ backgroundColor: sectionStyles.giveaway.bg, color: sectionStyles.giveaway.text }}>
            <div className="max-w-3xl mx-auto text-center space-y-5">
              <h2 className="text-3xl font-bold">Giveaway</h2>
              <p className="text-lg leading-relaxed whitespace-pre-wrap opacity-85">{config.giveaway_text || 'Hier findest du aktuelle Giveaways und Teilnahmeinfos.'}</p>
              {renderBlocks('giveaway')}
            </div>
          </section>
        )}

        {config.sections.includes('hunt') && (
          <section id="hunt" className="scroll-mt-24 py-12 p-5 rounded-3xl" style={{ backgroundColor: sectionStyles.hunt.bg, color: sectionStyles.hunt.text }}>
            <div className="max-w-3xl mx-auto text-center space-y-5">
              <h2 className="text-3xl font-bold">Hunt</h2>
              <p className="text-lg leading-relaxed whitespace-pre-wrap opacity-85">{config.hunt_text || 'Hier laeuft die aktuelle Hunt mit allen wichtigen Details.'}</p>
              {renderBlocks('hunt')}
            </div>
          </section>
        )}

        {hasStandaloneContentBlocks && (
          <section id="content" className="scroll-mt-24 py-12 p-5 rounded-3xl" style={{ backgroundColor: sectionStyles.content.bg, color: sectionStyles.content.text }}>
            <div className="max-w-4xl mx-auto space-y-6">
              <h2 className="text-3xl font-bold text-center">Inhalte</h2>
              {renderBlocks('content')}
            </div>
          </section>
        )}

        {config.sections.includes('contact') && (
          <section id="contact" className="scroll-mt-24 py-12 p-5 rounded-3xl" style={{ backgroundColor: sectionStyles.contact.bg, color: sectionStyles.contact.text }}>
            <div className="max-w-3xl mx-auto text-center space-y-8">
              <h2 className="text-3xl font-bold">Kontakt</h2>
              <p className="opacity-80">Du hast Fragen zu den Deals? Schreib mir einfach!</p>
              {config.contact_email ? (
                <a href={`mailto:${config.contact_email}`} className="inline-flex items-center gap-3 px-8 py-4 rounded-2xl border font-bold text-xl" style={{ borderColor: withAlpha(sectionStyles.contact.text, 0.25) }}>
                  <Mail style={{ color: config.main_color }} />
                  {config.contact_email}
                </a>
              ) : (
                <p className="opacity-60 italic">Keine Kontaktinformationen hinterlegt.</p>
              )}
              {renderBlocks('contact')}
            </div>
          </section>
        )}
      </main>

      {config.show_footer === 1 && (
        <footer className="py-16 border-t mt-24" style={{ backgroundColor: footerColor, color: footerTextColor, borderColor: withAlpha(footerTextColor, 0.2) }}>
          <div className="max-w-5xl mx-auto px-6 flex flex-col md:flex-row justify-between items-center gap-8">
            <div className="font-black text-2xl uppercase tracking-tighter">{config.display_name}</div>
            <div className="text-sm font-medium opacity-80">{config.footer_text}</div>
          </div>
        </footer>
      )}
    </div>
  );
};

export default PublicPage;
