const db = require('./database');

const clientsByUser = new Map();
const overlayTypes = ['bonushunt', 'nowplaying', 'offers', 'wager', 'profitloss'];

const parseJsonSafe = (value, fallback) => {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch (_) {
    return fallback;
  }
};

const defaultOverlayConfig = () => ({
  preset: 'clean',
  variant: 'normal',
  alignment: 'left',
  scale: 1,
  background: { enabled: true, opacity: 0.55 },
  colors: { primary: '#3b82f6', accent: '#22c55e', text: '#f8fafc', background: '#0f172a' },
  toggles: { showRtp: true, showVolatility: true, showMaxWin: true, showProvider: true },
  typography: { fontSize: 13, fontWeight: 700 }
});

const defaultOverlayConfigs = () => ({
  bonushunt: defaultOverlayConfig(),
  nowplaying: defaultOverlayConfig(),
  offers: defaultOverlayConfig(),
  wager: defaultOverlayConfig(),
  profitloss: defaultOverlayConfig()
});

const mergeOverlayConfigs = (value) => {
  const source = value && typeof value === 'object' ? value : {};
  const defaults = defaultOverlayConfigs();
  const merged = {};
  for (const type of overlayTypes) {
    merged[type] = {
      ...defaults[type],
      ...(source[type] || {}),
      background: { ...defaults[type].background, ...((source[type] || {}).background || {}) },
      colors: { ...defaults[type].colors, ...((source[type] || {}).colors || {}) },
      toggles: { ...defaults[type].toggles, ...((source[type] || {}).toggles || {}) },
      typography: { ...defaults[type].typography, ...((source[type] || {}).typography || {}) }
    };
  }
  return merged;
};

const ensureSet = (userId) => {
  if (!clientsByUser.has(userId)) clientsByUser.set(userId, new Set());
  return clientsByUser.get(userId);
};

const subscribe = (userId, res) => {
  const set = ensureSet(userId);
  set.add(res);
};

const unsubscribe = (userId, res) => {
  const set = clientsByUser.get(userId);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) clientsByUser.delete(userId);
};

const publish = (userId, event, payload) => {
  const set = clientsByUser.get(userId);
  if (!set || set.size === 0) return;
  const body = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of set) res.write(body);
};

const buildOverlayState = (userId) => {
  const config = db.prepare('SELECT * FROM websites WHERE user_id = ?').get(userId) || {};
  const bonushunts = db.prepare('SELECT * FROM bonushunts WHERE user_id = ? ORDER BY created_at DESC').all(userId);
  const nowPlaying = db.prepare(`
    SELECT cp.updated_at, s.id as slot_id, s.name, s.provider, s.rtp, s.volatility, s.max_win
    FROM current_playing cp
    LEFT JOIN slots s ON s.id = cp.slot_id
    WHERE cp.user_id = ?
  `).get(userId);

  const offers = db.prepare(`
    SELECT o.*,
      COUNT(oc.id) as clicks,
      COUNT(DISTINCT oc.session_key) as unique_clicks,
      MAX(oc.created_at) as last_activity
    FROM casino_offers o
    LEFT JOIN offer_clicks oc ON oc.offer_id = o.id
    WHERE o.user_id = ?
    GROUP BY o.id
    ORDER BY o.priority ASC, o.updated_at DESC
  `).all(userId);

  const activeSession = db.prepare(`
    SELECT * FROM stream_sessions
    WHERE user_id = ? AND end_time IS NULL
    ORDER BY id DESC
    LIMIT 1
  `).get(userId) || null;

  const latestSession = db.prepare(`
    SELECT * FROM stream_sessions
    WHERE user_id = ?
    ORDER BY id DESC
    LIMIT 1
  `).get(userId) || null;

  const sessionForOverlay = activeSession || latestSession;
  const recentBets = sessionForOverlay
    ? db.prepare(`
      SELECT id, amount, win_amount, slot_name, provider, created_at
      FROM bets
      WHERE user_id = ? AND session_id = ?
      ORDER BY id DESC
      LIMIT 8
    `).all(userId, sessionForOverlay.id)
    : [];

  const todayProfitLoss = db.prepare(`
    SELECT COALESCE(SUM(total_profit_loss), 0) as value
    FROM stream_sessions
    WHERE user_id = ? AND date(start_time) = date('now', 'localtime')
  `).get(userId).value || 0;

  return {
    timestamp: new Date().toISOString(),
    config: {
      ...config,
      sections: parseJsonSafe(config.sections, []),
      content_blocks: parseJsonSafe(config.content_blocks, []),
      section_styles: parseJsonSafe(config.section_styles, {}),
      overlay_configs: mergeOverlayConfigs(parseJsonSafe(config.overlay_configs, {})),
      overlay_scale: config.overlay_scale || 'medium',
      overlay_background_mode: config.overlay_background_mode || 'transparent',
      overlay_layout: config.overlay_layout || 'normal',
      overlay_font_family: config.overlay_font_family || 'inherit'
    },
    bonushunts,
    activeSession,
    latestSession,
    recentBets,
    todayProfitLoss,
    nowPlaying: nowPlaying || null,
    offers
  };
};

const emitSnapshot = (userId, reason = 'update') => {
  const state = buildOverlayState(userId);
  publish(userId, 'snapshot', { reason, state });
};

module.exports = {
  subscribe,
  unsubscribe,
  publish,
  buildOverlayState,
  emitSnapshot
};
