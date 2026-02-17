(() => {
  const body = document.body;
  const type = body.dataset.type;
  const token = body.dataset.token;
  const content = document.getElementById('content');
  const wrap = document.getElementById('wrap');
  const panel = wrap.querySelector('.panel');

  const esc = (v) => String(v ?? '').replace(/[&<>\"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtDate = (v) => {
    if (!v) return '-';
    try { return new Date(v).toLocaleTimeString(); } catch { return '-'; }
  };
  const fmtMoney = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return '0.00';
    return n.toFixed(2);
  };
  const clamp = (value, min, max, fallback) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  const hexToRgba = (hex, opacity) => {
    const value = String(hex || '').replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(value)) return `rgba(15,23,42,${opacity})`;
    const r = parseInt(value.slice(0, 2), 16);
    const g = parseInt(value.slice(2, 4), 16);
    const b = parseInt(value.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
  };
  const defaultTypeConfig = () => ({
    preset: 'clean',
    variant: 'normal',
    alignment: 'left',
    scale: 1,
    background: { enabled: true, opacity: 0.55 },
    colors: { primary: '#3b82f6', accent: '#22c55e', text: '#f8fafc', background: '#0f172a' },
    toggles: { showRtp: true, showVolatility: true, showMaxWin: true, showProvider: true },
    typography: { fontSize: 13, fontWeight: 700 }
  });
  const typeConfig = (state) => {
    const defaults = defaultTypeConfig();
    const all = (state?.config?.overlay_configs || {});
    const source = all[type] || {};
    return {
      ...defaults,
      ...source,
      background: { ...defaults.background, ...(source.background || {}) },
      colors: { ...defaults.colors, ...(source.colors || {}) },
      toggles: { ...defaults.toggles, ...(source.toggles || {}) },
      typography: { ...defaults.typography, ...(source.typography || {}) }
    };
  };

  const applyTheme = (config, overlayConfig) => {
    const bgMode = config.overlay_background_mode || 'transparent';
    const layout = overlayConfig.variant || config.overlay_layout || 'normal';
    wrap.className = `wrap variant-${layout}`;
    wrap.style.transform = `scale(${clamp(overlayConfig.scale, 0.75, 1.5, 1)})`;
    wrap.style.transformOrigin = overlayConfig.alignment === 'right' ? 'top right' : overlayConfig.alignment === 'center' ? 'top center' : 'top left';
    wrap.style.justifyContent = overlayConfig.alignment === 'right' ? 'flex-end' : overlayConfig.alignment === 'center' ? 'center' : 'flex-start';

    document.documentElement.style.setProperty('--font', config.overlay_font_family || 'inherit');
    document.documentElement.style.setProperty('--primary', overlayConfig.colors.primary || '#3b82f6');
    document.documentElement.style.setProperty('--accent', overlayConfig.colors.accent || config.main_color || '#22c55e');
    document.documentElement.style.setProperty('--fg', overlayConfig.colors.text || '#f8fafc');
    document.documentElement.style.setProperty('--row-size', `${clamp(overlayConfig.typography.fontSize, 10, 36, 13)}px`);
    document.documentElement.style.setProperty('--title-size', `${clamp(overlayConfig.typography.fontSize + 2, 12, 40, 15)}px`);
    document.documentElement.style.setProperty('--font-weight', `${Math.round(clamp(overlayConfig.typography.fontWeight, 300, 900, 700))}`);

    if (!overlayConfig.background.enabled) {
      document.documentElement.style.setProperty('--panel', 'transparent');
      panel.style.backdropFilter = 'none';
      panel.style.borderColor = 'transparent';
      return;
    }

    let opacity = clamp(overlayConfig.background.opacity, 0, 1, 0.55);
    if (bgMode === 'transparent') opacity = Math.min(opacity, 0.2);
    if (bgMode === 'semi') opacity = Math.max(opacity, 0.35);
    if (bgMode === 'solid') opacity = Math.max(opacity, 0.75);
    document.documentElement.style.setProperty('--panel', hexToRgba(overlayConfig.colors.background || config.nav_color || '#0f172a', opacity));
    panel.style.backdropFilter = opacity >= 0.15 ? 'blur(6px)' : 'none';
    panel.style.borderColor = 'rgba(255,255,255,0.14)';
  };

  const renderBonushunt = (state) => {
    const hunts = state.bonushunts || [];
    content.innerHTML = `
      <div class="title">Bonushunt</div>
      ${hunts.length === 0 ? '<div class="muted">Keine Eintraege</div>' : hunts.slice(0, 8).map((h) => `
        <div class="row">
          <div>${esc(h.title)}</div>
          <div class="badge ${esc(h.status)}">${esc(h.status)}</div>
        </div>
      `).join('')}
    `;
  };

  const renderNowPlaying = (state) => {
    const n = state.nowPlaying;
    const cfg = typeConfig(state);
    const rows = [];
    if (cfg.toggles.showRtp) rows.push(`<div class="row"><span>RTP</span><span>${esc(n?.rtp ?? '-')}</span></div>`);
    if (cfg.toggles.showVolatility) rows.push(`<div class="row"><span>Volatilitaet</span><span>${esc(n?.volatility || '-')}</span></div>`);
    if (cfg.toggles.showMaxWin) rows.push(`<div class="row"><span>Max-Win</span><span>${esc(n?.max_win || '-')}</span></div>`);
    content.innerHTML = `
      <div class="title">Now Playing</div>
      ${!n || !n.slot_id ? '<div class="muted">Kein aktiver Slot</div>' : `
        <div class="row"><strong>${esc(n.name)}</strong><span class="muted">${cfg.toggles.showProvider ? esc(n.provider || '') : ''}</span></div>
        ${rows.join('')}
        <div class="row muted"><span>Update</span><span>${fmtDate(n.updated_at)}</span></div>
      `}
    `;
  };

  const renderOffers = (state) => {
    const offers = (state.offers || []).filter((o) => Number(o.is_active) === 1).slice(0, 8);
    content.innerHTML = `
      <div class="title">Casino Offers</div>
      ${offers.length === 0 ? '<div class="muted">Keine aktiven Offers</div>' : offers.map((o) => `
        <a class="offer" href="/overlay/offers/click/${o.id}?token=${encodeURIComponent(token)}" target="_blank" rel="noopener noreferrer">
          <div class="row"><strong>${esc(o.title)}</strong><span class="muted">#${esc(o.priority)}</span></div>
          <div class="row muted"><span>${esc(o.description || '')}</span></div>
        </a>
      `).join('')}
    `;
  };

  const renderWager = (state) => {
    const session = state.activeSession || state.latestSession;
    const recent = state.recentBets || [];
    const currentBet = recent.length > 0 ? recent[0] : null;
    content.innerHTML = `
      <div class="title">Wager Live</div>
      ${!session ? '<div class="muted">Keine aktive Session</div>' : `
        <div class="row"><span>Aktueller Bet</span><span>${currentBet ? fmtMoney(currentBet.amount) : '-'}</span></div>
        <div class="row"><span>Session Wager</span><span>${fmtMoney(session.total_wager)}</span></div>
        <div class="row muted"><span>Bets</span><span>${esc(session.number_of_bets || 0)}</span></div>
        <div class="row muted"><span>Session</span><span>#${esc(session.id)}</span></div>
      `}
      ${recent.length === 0 ? '' : `
        <div class="row muted"><span>Letzte Bets</span><span></span></div>
        ${recent.slice(0, 5).map((b) => `
          <div class="row">
            <span>${esc(b.slot_name || 'Slot')}</span>
            <span>${fmtMoney(b.amount)}</span>
          </div>
        `).join('')}
      `}
    `;
  };

  const renderProfitLoss = (state) => {
    const session = state.activeSession || state.latestSession;
    const pnl = Number(session?.total_profit_loss || 0);
    const color = pnl > 0 ? '#16a34a' : (pnl < 0 ? '#dc2626' : '#9ca3af');
    content.innerHTML = `
      <div class="title">Profit / Loss</div>
      ${!session ? '<div class="muted">Keine Session-Daten</div>' : `
        <div class="row"><span>Session</span><span>#${esc(session.id)}</span></div>
        <div class="row"><span>Status</span><span>${session.end_time ? 'beendet' : 'live'}</span></div>
        <div class="row"><span>P/L</span><span style="color:${color}; font-weight:800">${fmtMoney(pnl)}</span></div>
        <div class="row muted"><span>Tageswert</span><span>${fmtMoney(state.todayProfitLoss || 0)}</span></div>
      `}
    `;
  };

  const render = (state) => {
    if (!state) return;
    const cfg = typeConfig(state);
    applyTheme(state.config || {}, cfg);
    if (type === 'bonushunt') return renderBonushunt(state);
    if (type === 'nowplaying') return renderNowPlaying(state);
    if (type === 'offers') return renderOffers(state);
    if (type === 'wager') return renderWager(state);
    if (type === 'profitloss') return renderProfitLoss(state);
    content.innerHTML = '<div class="muted">Unbekannter Overlay-Typ</div>';
  };

  const events = new EventSource(`/overlay/events?token=${encodeURIComponent(token)}`);
  events.addEventListener('snapshot', (e) => {
    try {
      const payload = JSON.parse(e.data);
      render(payload.state);
    } catch (_) {
      content.innerHTML = '<div class="muted">Ungueltige Overlay-Daten</div>';
    }
  });
  events.onerror = () => {
    content.innerHTML = '<div class="muted">Verbindung wird neu aufgebaut ...</div>';
  };
})();
