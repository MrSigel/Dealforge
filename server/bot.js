const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const db = require('./database');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('./auth');
const overlayHub = require('./overlayHub');
const automation = require('./botAutomation');

const canModerateRoles = new Set(['owner', 'admin', 'moderator']);
const canManageSessionRoles = new Set(['owner', 'admin']);

const auth = (req, res, next) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Not authenticated' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.userId;
    const user = db.prepare('SELECT role FROM users WHERE id = ?').get(req.userId);
    req.userRole = user?.role || 'owner';
    next();
  } catch (error) {
    res.status(401).json({ error: 'Invalid token' });
  }
};

const requireModerator = (req, res, next) => {
  if (!canModerateRoles.has(req.userRole)) {
    return res.status(403).json({ error: 'Insufficient permissions' });
  }
  next();
};

const requireOwnerAdmin = (req, res, next) => {
  if (!canManageSessionRoles.has(req.userRole)) {
    return res.status(403).json({ error: 'Insufficient permissions' });
  }
  next();
};

const sourceIp = (req) => {
  const forwarded = req.headers['x-forwarded-for'];
  return Array.isArray(forwarded) ? forwarded[0] : (forwarded ? String(forwarded).split(',')[0] : req.ip || 'unknown');
};

const logAction = (req, action, entity, entityId, payload, reversible = 1) => {
  db.prepare('INSERT INTO bot_logs (user_id, action, entity, entity_id, payload, source_ip, actor_role, reversible) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(req.userId, action, entity, entityId || null, JSON.stringify(payload || {}), sourceIp(req), req.userRole || 'owner', reversible ? 1 : 0);
};

const validateStatus = (status) => ['open', 'active', 'completed'].includes(status);
const overlayTypes = ['bonushunt', 'nowplaying', 'offers', 'wager', 'profitloss'];
const overlayPresets = new Set(['minimal', 'clean', 'neon', 'dark']);
const overlayVariants = new Set(['compact', 'normal', 'large']);
const overlayAlignments = new Set(['left', 'center', 'right']);
const overlayHexColor = /^#([0-9a-fA-F]{6})$/;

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

const clamp = (value, min, max, fallback) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

const mergeOverlayConfig = (value, current = defaultOverlayConfig()) => {
  const source = value && typeof value === 'object' ? value : {};
  const background = source.background && typeof source.background === 'object' ? source.background : {};
  const colors = source.colors && typeof source.colors === 'object' ? source.colors : {};
  const toggles = source.toggles && typeof source.toggles === 'object' ? source.toggles : {};
  const typography = source.typography && typeof source.typography === 'object' ? source.typography : {};

  const keepHex = (candidate, fallback) => overlayHexColor.test(String(candidate || '')) ? String(candidate) : fallback;

  return {
    preset: overlayPresets.has(source.preset) ? source.preset : current.preset,
    variant: overlayVariants.has(source.variant) ? source.variant : current.variant,
    alignment: overlayAlignments.has(source.alignment) ? source.alignment : current.alignment,
    scale: clamp(source.scale, 0.75, 1.5, current.scale),
    background: {
      enabled: typeof background.enabled === 'boolean' ? background.enabled : current.background.enabled,
      opacity: clamp(background.opacity, 0, 1, current.background.opacity)
    },
    colors: {
      primary: keepHex(colors.primary, current.colors.primary),
      accent: keepHex(colors.accent, current.colors.accent),
      text: keepHex(colors.text, current.colors.text),
      background: keepHex(colors.background, current.colors.background)
    },
    toggles: {
      showRtp: typeof toggles.showRtp === 'boolean' ? toggles.showRtp : current.toggles.showRtp,
      showVolatility: typeof toggles.showVolatility === 'boolean' ? toggles.showVolatility : current.toggles.showVolatility,
      showMaxWin: typeof toggles.showMaxWin === 'boolean' ? toggles.showMaxWin : current.toggles.showMaxWin,
      showProvider: typeof toggles.showProvider === 'boolean' ? toggles.showProvider : current.toggles.showProvider
    },
    typography: {
      fontSize: clamp(typography.fontSize, 10, 36, current.typography.fontSize),
      fontWeight: clamp(typography.fontWeight, 300, 900, current.typography.fontWeight)
    }
  };
};

const normalizeOverlayConfigs = (value) => {
  const source = value && typeof value === 'object' ? value : {};
  const defaults = defaultOverlayConfigs();
  const next = {};
  for (const type of overlayTypes) {
    next[type] = mergeOverlayConfig(source[type], defaults[type]);
  }
  return next;
};

const parseJsonSafe = (value, fallback) => {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch (_) {
    return fallback;
  }
};

const readOverlayConfigs = (userId) => {
  const row = db.prepare('SELECT overlay_configs FROM websites WHERE user_id = ?').get(userId);
  const parsed = parseJsonSafe(row?.overlay_configs, {});
  return normalizeOverlayConfigs(parsed);
};

const writeOverlayConfigs = (userId, configs) => {
  const normalized = normalizeOverlayConfigs(configs);
  const website = db.prepare('SELECT display_name FROM websites WHERE user_id = ?').get(userId);
  db.prepare(`
    INSERT INTO websites (user_id, display_name, overlay_configs)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      overlay_configs = excluded.overlay_configs
  `).run(userId, website?.display_name || 'Dealforge', JSON.stringify(normalized));
  return normalized;
};

const getOffersWithMetrics = (userId) => db.prepare(`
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

const getActiveSession = (userId) => db.prepare(`
  SELECT * FROM stream_sessions
  WHERE user_id = ? AND end_time IS NULL
  ORDER BY id DESC
  LIMIT 1
`).get(userId) || null;

const getRecentSessions = (userId, limit = 20) => db.prepare(`
  SELECT * FROM stream_sessions
  WHERE user_id = ?
  ORDER BY id DESC
  LIMIT ?
`).all(userId, limit);

const recalculateSession = (sessionId) => {
  const session = db.prepare('SELECT * FROM stream_sessions WHERE id = ?').get(sessionId);
  if (!session) return null;

  const betAgg = db.prepare(`
    SELECT
      COUNT(*) as count_bets,
      COALESCE(SUM(amount), 0) as total_wager,
      COALESCE(SUM(win_amount), 0) as total_win
    FROM bets
    WHERE session_id = ?
  `).get(sessionId);

  const bonusAgg = db.prepare(`
    SELECT
      COUNT(*) as count_bonus,
      COALESCE(SUM(result_win), 0) as total_bonus_win
    FROM bonushunts
    WHERE session_id = ?
  `).get(sessionId);

  const totalWager = Number(betAgg.total_wager || 0);
  const totalWin = Number(betAgg.total_win || 0);
  const totalBonusWin = Number(bonusAgg.total_bonus_win || 0);
  const startBalance = Number.isFinite(Number(session.start_balance)) ? Number(session.start_balance) : null;
  const endBalance = Number.isFinite(Number(session.end_balance)) ? Number(session.end_balance) : null;
  const totalProfitLoss = (startBalance !== null && endBalance !== null)
    ? (endBalance - startBalance)
    : (totalWin + totalBonusWin - totalWager);

  db.prepare(`
    UPDATE stream_sessions
    SET
      total_wager = ?,
      total_profit_loss = ?,
      number_of_bets = ?,
      number_of_bonuses = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(totalWager, totalProfitLoss, Number(betAgg.count_bets || 0), Number(bonusAgg.count_bonus || 0), sessionId);

  return db.prepare('SELECT * FROM stream_sessions WHERE id = ?').get(sessionId);
};

const buildPerformanceStats = (userId, filters = {}) => {
  const normalized = {
    from: normalizeDateInput(filters.from),
    to: normalizeDateInput(filters.to),
    sessionId: filters.sessionId,
    slotId: filters.slotId
  };
  const where = ['s.user_id = ?'];
  const params = [userId];

  if (normalized.from) {
    where.push('s.start_time >= ?');
    params.push(normalized.from);
  }
  if (normalized.to) {
    where.push('s.start_time <= ?');
    params.push(normalized.to);
  }
  if (normalized.sessionId) {
    where.push('s.id = ?');
    params.push(Number(normalized.sessionId));
  }

  const whereSql = where.join(' AND ');

  const slotWhere = ['b.user_id = ?'];
  const slotParams = [userId];
  if (normalized.from) { slotWhere.push('b.created_at >= ?'); slotParams.push(normalized.from); }
  if (normalized.to) { slotWhere.push('b.created_at <= ?'); slotParams.push(normalized.to); }
  if (normalized.sessionId) { slotWhere.push('b.session_id = ?'); slotParams.push(Number(normalized.sessionId)); }
  if (normalized.slotId) { slotWhere.push('b.slot_id = ?'); slotParams.push(Number(normalized.slotId)); }
  const slotWhereSql = slotWhere.join(' AND ');

  const slotPerformance = db.prepare(`
    SELECT
      COALESCE(b.slot_name, s2.name, 'Unbekannt') as slot_name,
      COALESCE(b.provider, s2.provider, '') as provider,
      ROUND(COALESCE(SUM(b.amount), 0), 2) as total_wager,
      ROUND(COALESCE(SUM(b.win_amount), 0), 2) as total_win,
      ROUND(COALESCE(SUM(b.win_amount) - SUM(b.amount), 0), 2) as profit_loss,
      ROUND(CASE WHEN COALESCE(SUM(b.amount), 0) = 0 THEN 0 ELSE ((SUM(b.win_amount) - SUM(b.amount)) / SUM(b.amount)) * 100 END, 2) as roi
    FROM bets b
    LEFT JOIN slots s2 ON s2.id = b.slot_id
    WHERE ${slotWhereSql}
    GROUP BY COALESCE(b.slot_name, s2.name, 'Unbekannt'), COALESCE(b.provider, s2.provider, '')
    ORDER BY total_wager DESC
  `).all(...slotParams);

  const bonushuntPerformance = db.prepare(`
    SELECT
      COUNT(*) as total_entries,
      ROUND(COALESCE(AVG(buy_in), 0), 2) as avg_bonus_cost,
      ROUND(COALESCE(AVG(result_win), 0), 2) as avg_win,
      ROUND(COALESCE(AVG(result_multiplier), 0), 2) as avg_multiplier,
      ROUND(CASE WHEN COALESCE(SUM(buy_in), 0) = 0 THEN 0 ELSE ((SUM(result_win) - SUM(buy_in)) / SUM(buy_in)) * 100 END, 2) as roi
    FROM bonushunts
    WHERE user_id = ?
      AND (${normalized.from ? "updated_at >= ?" : "1=1"})
      AND (${normalized.to ? "updated_at <= ?" : "1=1"})
      AND (${normalized.sessionId ? "session_id = ?" : "1=1"})
  `).get(
    userId,
    ...(normalized.from ? [normalized.from] : []),
    ...(normalized.to ? [normalized.to] : []),
    ...(normalized.sessionId ? [Number(normalized.sessionId)] : [])
  );

  const sessionPerformance = db.prepare(`
    SELECT
      s.id,
      s.start_time,
      s.end_time,
      ROUND((julianday(COALESCE(s.end_time, CURRENT_TIMESTAMP)) - julianday(s.start_time)) * 24 * 60, 2) as duration_minutes,
      ROUND(COALESCE(s.total_wager, 0), 2) as total_wager,
      ROUND(COALESCE(s.total_profit_loss, 0), 2) as total_profit_loss,
      ROUND(CASE
        WHEN ((julianday(COALESCE(s.end_time, CURRENT_TIMESTAMP)) - julianday(s.start_time)) * 24 * 60) <= 0
        THEN 0
        ELSE COALESCE(s.total_wager, 0) / ((julianday(COALESCE(s.end_time, CURRENT_TIMESTAMP)) - julianday(s.start_time)) * 24 * 60)
      END, 2) as wager_per_minute,
      ROUND(CASE
        WHEN ((julianday(COALESCE(s.end_time, CURRENT_TIMESTAMP)) - julianday(s.start_time)) * 24 * 60) <= 0
        THEN 0
        ELSE COALESCE(s.total_profit_loss, 0) / ((julianday(COALESCE(s.end_time, CURRENT_TIMESTAMP)) - julianday(s.start_time)) * 24 * 60)
      END, 2) as profit_per_minute
    FROM stream_sessions s
    WHERE ${whereSql}
    ORDER BY s.id DESC
    LIMIT 100
  `).all(...params);

  return { slotPerformance, bonushuntPerformance, sessionPerformance };
};

const ensureOverlayToken = (userId) => {
  let row = db.prepare('SELECT token, revoked FROM overlay_tokens WHERE user_id = ?').get(userId);
  if (!row) {
    const token = crypto.randomBytes(24).toString('hex');
    db.prepare('INSERT INTO overlay_tokens (user_id, token, revoked, updated_at) VALUES (?, ?, 0, CURRENT_TIMESTAMP)').run(userId, token);
    row = { token, revoked: 0 };
  }
  return row;
};

const isFreshTimestamp = (ts) => {
  const parsed = typeof ts === 'number' ? ts : Date.parse(ts);
  if (!Number.isFinite(parsed)) return false;
  return Math.abs(Date.now() - parsed) <= 5 * 60 * 1000;
};

const parseSource = (value) => {
  const allowed = new Set(['extension', 'overlay', 'webhook']);
  return allowed.has(value) ? value : 'extension';
};

const normalizeDateInput = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().replace('T', ' ').slice(0, 19);
};

router.get('/summary', auth, (req, res) => {
  automation.ensureRules(req.userId);
  const bonushunts = db.prepare('SELECT * FROM bonushunts WHERE user_id = ? ORDER BY created_at DESC').all(req.userId);
  const slots = db.prepare('SELECT * FROM slots WHERE user_id = ? ORDER BY updated_at DESC').all(req.userId);
  const currentPlaying = db.prepare(`
    SELECT cp.user_id, cp.updated_at, s.id as slot_id, s.name, s.provider, s.rtp, s.volatility, s.max_win
    FROM current_playing cp
    LEFT JOIN slots s ON s.id = cp.slot_id
    WHERE cp.user_id = ?
  `).get(req.userId);
  const offers = getOffersWithMetrics(req.userId);
  const activeSession = getActiveSession(req.userId);
  if (activeSession) recalculateSession(activeSession.id);
  const sessions = getRecentSessions(req.userId, 20);
  const recentBets = db.prepare(`
    SELECT id, session_id, amount, win_amount, slot_id, slot_name, provider, source, created_at, updated_at
    FROM bets
    WHERE user_id = ?
    ORDER BY id DESC
    LIMIT 30
  `).all(req.userId);
  const stats = buildPerformanceStats(req.userId, {});

  const tokenRow = ensureOverlayToken(req.userId);
  const ingestTokenRow = automation.ensureIngestToken(req.userId);
  const rules = automation.getRules(req.userId);
  const modQueue = automation.getModQueue(req.userId);
  const website = db.prepare('SELECT overlay_scale, overlay_background_mode, overlay_layout, overlay_font_family FROM websites WHERE user_id = ?').get(req.userId) || {};
  const overlayConfigs = readOverlayConfigs(req.userId);

  res.json({
    bonushunts,
    slots,
    currentPlaying,
    offers,
    activeSession: getActiveSession(req.userId),
    sessions,
    recentBets,
    stats,
    overlay: {
      token: tokenRow.revoked ? null : tokenRow.token,
      revoked: Number(tokenRow.revoked) === 1,
      settings: {
        overlay_scale: website.overlay_scale || 'medium',
        overlay_background_mode: website.overlay_background_mode || 'transparent',
        overlay_layout: website.overlay_layout || 'normal',
        overlay_font_family: website.overlay_font_family || 'inherit'
      },
      configs: overlayConfigs
    },
    ingest: {
      token: ingestTokenRow.revoked ? null : ingestTokenRow.token,
      revoked: Number(ingestTokenRow.revoked) === 1
    },
    rules,
    modQueueCount: modQueue.length,
    permissions: {
      role: req.userRole,
      canModerate: canModerateRoles.has(req.userRole),
      canManageSessions: canManageSessionRoles.has(req.userRole)
    }
  });
});

router.post('/overlay-links/rotate', auth, requireModerator, (req, res) => {
  const token = crypto.randomBytes(24).toString('hex');
  db.prepare(`
    INSERT INTO overlay_tokens (user_id, token, revoked, updated_at)
    VALUES (?, ?, 0, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET
      token = excluded.token,
      revoked = 0,
      updated_at = CURRENT_TIMESTAMP
  `).run(req.userId, token);

  logAction(req, 'rotate', 'overlay_token', req.userId, { rotated: true }, 1);
  overlayHub.emitSnapshot(req.userId, 'token_rotated');
  res.json({ token, revoked: false });
});

router.post('/overlay-links/revoke', auth, requireModerator, (req, res) => {
  db.prepare('UPDATE overlay_tokens SET revoked = 1, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').run(req.userId);
  logAction(req, 'revoke', 'overlay_token', req.userId, { revoked: true }, 1);
  res.json({ revoked: true });
});

router.get('/events/schema', auth, (req, res) => {
  res.json({
    eventTypes: automation.EVENT_TYPES,
    payloadExamples: {
      SLOT_CHANGED: { slot_name: 'Wanted Dead or a Wild', provider: 'Hacksaw', rtp: 96.4, volatility: 'High', max_win: '12000x', confidence: 0.93 },
      SESSION_STARTED: { session_id: 'stream-123', started_at: new Date().toISOString(), start_balance: 1000, confidence: 1 },
      SESSION_UPDATED: { session_id: 'stream-123', end_balance: 920.5, confidence: 0.9 },
      SESSION_ENDED: { session_id: 'stream-123', ended_at: new Date().toISOString(), end_balance: 1120.75, confidence: 1 },
      BET_PLACED: { bet_id: 'round-889', amount: 2, slot_name: 'Wanted Dead or a Wild', provider: 'Hacksaw', timestamp: new Date().toISOString(), confidence: 0.95 },
      BET_RESULTED: { bet_id: 'round-889', win_amount: 6.5, timestamp: new Date().toISOString(), confidence: 0.95 },
      BONUS_PURCHASED: { title: 'Friday Hunt', buy_in: 100, notes: 'Warmup', confidence: 0.9 },
      BONUS_OPENED: { bonushunt_id: 12, title: 'Friday Hunt', confidence: 0.95 },
      BONUS_RESULTED: { bonushunt_id: 12, title: 'Friday Hunt', win_amount: 187.5, multiplier: 1.88, notes: 'Result captured', confidence: 0.98 },
      OFFER_CLICKED: { offer_id: 5, session_key: 'abc123', ip: '127.0.0.1', user_agent: 'Browser', confidence: 1 },
      OFFER_ACTIVATED: { offer_id: 5, confidence: 1 },
      OFFER_DEACTIVATED: { offer_id: 5, confidence: 1 },
      THEME_CHANGED: { main_color: '#3b82f6', overlay_layout: 'compact', confidence: 1 },
      MOD_ACTION: { action: 'approve', target: 'bonushunt', target_id: 10, confidence: 1 }
    }
  });
});

router.post('/ingest-token/rotate', auth, requireModerator, (req, res) => {
  const token = crypto.randomBytes(24).toString('hex');
  db.prepare(`
    INSERT INTO bot_ingest_tokens (user_id, token, revoked, updated_at)
    VALUES (?, ?, 0, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET
      token = excluded.token,
      revoked = 0,
      updated_at = CURRENT_TIMESTAMP
  `).run(req.userId, token);
  logAction(req, 'rotate', 'ingest_token', req.userId, { rotated: true }, 1);
  res.json({ token, revoked: false });
});

router.post('/ingest-token/revoke', auth, requireModerator, (req, res) => {
  db.prepare('UPDATE bot_ingest_tokens SET revoked = 1, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?').run(req.userId);
  logAction(req, 'revoke', 'ingest_token', req.userId, { revoked: true }, 1);
  res.json({ revoked: true });
});

router.post('/events/ingest', (req, res) => {
  const token = String(req.headers['x-bot-token'] || req.query.token || '');
  const ingest = db.prepare('SELECT * FROM bot_ingest_tokens WHERE token = ? AND revoked = 0').get(token);
  if (!ingest) return res.status(401).json({ error: 'Invalid ingest token' });

  const { event_type, payload = {}, nonce, timestamp, source = 'extension', event_uid } = req.body || {};
  if (!automation.EVENT_TYPES.includes(event_type)) return res.status(400).json({ error: 'Unsupported event_type' });
  if (!nonce || !timestamp) return res.status(400).json({ error: 'nonce and timestamp are required' });
  if (!isFreshTimestamp(timestamp)) return res.status(400).json({ error: 'stale_or_invalid_timestamp' });

  const perMinute = db.prepare(`
    SELECT COUNT(*) as c
    FROM bot_events
    WHERE user_id = ? AND received_at >= datetime('now', '-60 seconds')
  `).get(ingest.user_id).c;
  if (perMinute >= 120) return res.status(429).json({ error: 'rate_limited' });

  const uid = event_uid || crypto.randomBytes(12).toString('hex');

  try {
    const eventId = automation.queueEvent(
      ingest.user_id,
      event_type,
      payload,
      parseSource(source),
      uid,
      String(nonce)
    );
    db.prepare('INSERT INTO bot_logs (user_id, action, entity, entity_id, payload, source_ip, actor_role, reversible) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(ingest.user_id, 'ingest', 'event', eventId, JSON.stringify({ event_type, source }), sourceIp(req), 'system', 1);
    res.json({ accepted: true, event_id: eventId, queued: true });
  } catch (error) {
    if (String(error.message).includes('UNIQUE')) {
      return res.status(409).json({ error: 'duplicate_event_or_nonce' });
    }
    res.status(500).json({ error: 'ingest_failed' });
  }
});

router.put('/overlay-settings', auth, requireModerator, (req, res) => {
  const {
    overlay_scale = 'medium',
    overlay_background_mode = 'transparent',
    overlay_layout = 'normal',
    overlay_font_family = 'inherit'
  } = req.body || {};

  db.prepare(`
    INSERT INTO websites (user_id, display_name, overlay_scale, overlay_background_mode, overlay_layout, overlay_font_family)
    VALUES (?, 'Dealforge', ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      overlay_scale = excluded.overlay_scale,
      overlay_background_mode = excluded.overlay_background_mode,
      overlay_layout = excluded.overlay_layout,
      overlay_font_family = excluded.overlay_font_family
  `).run(req.userId, overlay_scale, overlay_background_mode, overlay_layout, overlay_font_family);

  logAction(req, 'update', 'overlay_settings', req.userId, { overlay_scale, overlay_background_mode, overlay_layout, overlay_font_family }, 1);
  overlayHub.emitSnapshot(req.userId, 'overlay_settings');
  res.json({ overlay_scale, overlay_background_mode, overlay_layout, overlay_font_family });
});

router.get('/overlay-config', auth, (req, res) => {
  res.json(readOverlayConfigs(req.userId));
});

router.put('/overlay-config/:type', auth, requireModerator, (req, res) => {
  const type = String(req.params.type || '');
  if (!overlayTypes.includes(type)) return res.status(404).json({ error: 'Unknown overlay type' });

  const current = readOverlayConfigs(req.userId);
  const next = { ...current, [type]: mergeOverlayConfig(req.body, current[type]) };
  const saved = writeOverlayConfigs(req.userId, next);

  logAction(req, 'update', 'overlay_config', req.userId, { type, config: saved[type] }, 1);
  overlayHub.emitSnapshot(req.userId, 'overlay_config_updated');
  res.json(saved[type]);
});

router.post('/overlay-config/:type/reset', auth, requireModerator, (req, res) => {
  const type = String(req.params.type || '');
  if (!overlayTypes.includes(type)) return res.status(404).json({ error: 'Unknown overlay type' });

  const current = readOverlayConfigs(req.userId);
  const next = { ...current, [type]: defaultOverlayConfig() };
  const saved = writeOverlayConfigs(req.userId, next);

  logAction(req, 'reset', 'overlay_config', req.userId, { type }, 1);
  overlayHub.emitSnapshot(req.userId, 'overlay_config_reset');
  res.json(saved[type]);
});

router.get('/bonushunts', auth, (req, res) => {
  const rows = db.prepare('SELECT * FROM bonushunts WHERE user_id = ? ORDER BY created_at DESC').all(req.userId);
  res.json(rows);
});

router.post('/bonushunts', auth, requireModerator, (req, res) => {
  const { title, status = 'open', buy_in = 0, notes = '', result_win = 0, result_multiplier = 0 } = req.body || {};
  if (!title || !validateStatus(status)) return res.status(400).json({ error: 'Invalid bonushunt payload' });
  const activeSession = getActiveSession(req.userId);
  const sessionId = req.body?.session_id ? Number(req.body.session_id) : (activeSession?.id || null);

  const info = db.prepare(`
    INSERT INTO bonushunts (user_id, title, status, buy_in, notes, session_id, result_win, result_multiplier, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
  `).run(req.userId, title, status, Number(buy_in) || 0, notes, sessionId, Number(result_win) || 0, Number(result_multiplier) || 0);

  const row = db.prepare('SELECT * FROM bonushunts WHERE id = ? AND user_id = ?').get(info.lastInsertRowid, req.userId);
  if (row?.session_id) automation.recalculateSessionById(row.session_id);
  logAction(req, 'create', 'bonushunt', row.id, row, 1);
  overlayHub.emitSnapshot(req.userId, 'bonushunt_created');
  res.json(row);
});

router.put('/bonushunts/:id', auth, requireModerator, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM bonushunts WHERE id = ? AND user_id = ?').get(id, req.userId);
  if (!existing) return res.status(404).json({ error: 'Bonushunt not found' });
  if (existing.locked && req.userRole === 'moderator') return res.status(403).json({ error: 'Entry is locked' });

  const {
    title = existing.title,
    status = existing.status,
    buy_in = existing.buy_in,
    notes = existing.notes,
    session_id = existing.session_id,
    result_win = existing.result_win,
    result_multiplier = existing.result_multiplier
  } = req.body || {};
  if (!title || !validateStatus(status)) return res.status(400).json({ error: 'Invalid bonushunt payload' });

  db.prepare(`
    UPDATE bonushunts
    SET title = ?, status = ?, buy_in = ?, notes = ?, session_id = ?, result_win = ?, result_multiplier = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND user_id = ?
  `).run(title, status, Number(buy_in) || 0, notes, session_id ? Number(session_id) : null, Number(result_win) || 0, Number(result_multiplier) || 0, id, req.userId);

  const row = db.prepare('SELECT * FROM bonushunts WHERE id = ? AND user_id = ?').get(id, req.userId);
  if (existing.session_id) automation.recalculateSessionById(existing.session_id);
  if (row?.session_id && row.session_id !== existing.session_id) automation.recalculateSessionById(row.session_id);
  logAction(req, 'update', 'bonushunt', id, row, 1);
  overlayHub.emitSnapshot(req.userId, 'bonushunt_updated');
  res.json(row);
});

router.delete('/bonushunts/:id', auth, requireModerator, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM bonushunts WHERE id = ? AND user_id = ?').get(id, req.userId);
  if (!existing) return res.status(404).json({ error: 'Bonushunt not found' });
  if (existing.locked && req.userRole === 'moderator') return res.status(403).json({ error: 'Entry is locked' });

  db.prepare('DELETE FROM bonushunts WHERE id = ? AND user_id = ?').run(id, req.userId);
  if (existing.session_id) automation.recalculateSessionById(existing.session_id);
  logAction(req, 'delete', 'bonushunt', id, existing, 1);
  overlayHub.emitSnapshot(req.userId, 'bonushunt_deleted');
  res.json({ message: 'Deleted' });
});

router.patch('/bonushunts/:id/lock', auth, requireModerator, (req, res) => {
  const id = Number(req.params.id);
  const { locked = 1 } = req.body || {};
  const existing = db.prepare('SELECT * FROM bonushunts WHERE id = ? AND user_id = ?').get(id, req.userId);
  if (!existing) return res.status(404).json({ error: 'Bonushunt not found' });

  db.prepare('UPDATE bonushunts SET locked = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?')
    .run(locked ? 1 : 0, id, req.userId);

  const row = db.prepare('SELECT * FROM bonushunts WHERE id = ? AND user_id = ?').get(id, req.userId);
  logAction(req, 'lock', 'bonushunt', id, row, 1);
  overlayHub.emitSnapshot(req.userId, 'bonushunt_locked');
  res.json(row);
});

router.get('/slots', auth, (req, res) => {
  const rows = db.prepare('SELECT * FROM slots WHERE user_id = ? ORDER BY updated_at DESC').all(req.userId);
  res.json(rows);
});

router.post('/slots', auth, requireModerator, (req, res) => {
  const { name, provider = '', rtp = null, volatility = '', max_win = '' } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Slot name is required' });

  const info = db.prepare(`
    INSERT INTO slots (user_id, name, provider, rtp, volatility, max_win, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
  `).run(req.userId, name, provider, rtp !== null && rtp !== '' ? Number(rtp) : null, volatility, max_win);

  const row = db.prepare('SELECT * FROM slots WHERE id = ? AND user_id = ?').get(info.lastInsertRowid, req.userId);
  logAction(req, 'create', 'slot', row.id, row, 1);
  overlayHub.emitSnapshot(req.userId, 'slot_created');
  res.json(row);
});

router.put('/slots/:id', auth, requireModerator, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM slots WHERE id = ? AND user_id = ?').get(id, req.userId);
  if (!existing) return res.status(404).json({ error: 'Slot not found' });

  const {
    name = existing.name,
    provider = existing.provider,
    rtp = existing.rtp,
    volatility = existing.volatility,
    max_win = existing.max_win
  } = req.body || {};

  if (!name) return res.status(400).json({ error: 'Slot name is required' });

  db.prepare(`
    UPDATE slots
    SET name = ?, provider = ?, rtp = ?, volatility = ?, max_win = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND user_id = ?
  `).run(name, provider, rtp !== null && rtp !== '' ? Number(rtp) : null, volatility, max_win, id, req.userId);

  const row = db.prepare('SELECT * FROM slots WHERE id = ? AND user_id = ?').get(id, req.userId);
  logAction(req, 'update', 'slot', id, row, 1);
  overlayHub.emitSnapshot(req.userId, 'slot_updated');
  res.json(row);
});

router.delete('/slots/:id', auth, requireModerator, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM slots WHERE id = ? AND user_id = ?').get(id, req.userId);
  if (!existing) return res.status(404).json({ error: 'Slot not found' });

  db.prepare('UPDATE current_playing SET slot_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND slot_id = ?')
    .run(req.userId, id);
  db.prepare('DELETE FROM slots WHERE id = ? AND user_id = ?').run(id, req.userId);
  logAction(req, 'delete', 'slot', id, existing, 1);
  overlayHub.emitSnapshot(req.userId, 'slot_deleted');
  res.json({ message: 'Deleted' });
});

router.get('/current-playing', auth, (req, res) => {
  const row = db.prepare(`
    SELECT cp.user_id, cp.updated_at, s.id as slot_id, s.name, s.provider, s.rtp, s.volatility, s.max_win
    FROM current_playing cp
    LEFT JOIN slots s ON s.id = cp.slot_id
    WHERE cp.user_id = ?
  `).get(req.userId);
  res.json(row || null);
});

router.put('/current-playing', auth, requireModerator, (req, res) => {
  const { slot_id = null } = req.body || {};
  if (slot_id !== null) {
    const exists = db.prepare('SELECT id FROM slots WHERE id = ? AND user_id = ?').get(Number(slot_id), req.userId);
    if (!exists) return res.status(404).json({ error: 'Slot not found' });
  }

  db.prepare(`
    INSERT INTO current_playing (user_id, slot_id, updated_at)
    VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET
      slot_id = excluded.slot_id,
      updated_at = CURRENT_TIMESTAMP
  `).run(req.userId, slot_id === null ? null : Number(slot_id));

  const row = db.prepare(`
    SELECT cp.user_id, cp.updated_at, s.id as slot_id, s.name, s.provider, s.rtp, s.volatility, s.max_win
    FROM current_playing cp
    LEFT JOIN slots s ON s.id = cp.slot_id
    WHERE cp.user_id = ?
  `).get(req.userId);

  logAction(req, 'update', 'current_playing', row?.slot_id || null, row, 1);
  overlayHub.emitSnapshot(req.userId, 'current_playing_updated');
  res.json(row || null);
});

router.get('/offers', auth, (req, res) => {
  res.json(getOffersWithMetrics(req.userId));
});

router.post('/offers', auth, requireModerator, (req, res) => {
  const { title, description = '', link = '', is_active = 1, priority = 100 } = req.body || {};
  if (!title) return res.status(400).json({ error: 'Offer title is required' });

  const info = db.prepare(`
    INSERT INTO casino_offers (user_id, title, description, link, is_active, priority, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
  `).run(req.userId, title, description, link, is_active ? 1 : 0, Number(priority) || 100);

  const row = db.prepare('SELECT * FROM casino_offers WHERE id = ? AND user_id = ?').get(info.lastInsertRowid, req.userId);
  logAction(req, 'create', 'offer', row.id, row, 1);
  overlayHub.emitSnapshot(req.userId, 'offer_created');
  res.json(row);
});

router.put('/offers/:id', auth, requireModerator, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM casino_offers WHERE id = ? AND user_id = ?').get(id, req.userId);
  if (!existing) return res.status(404).json({ error: 'Offer not found' });
  if (existing.locked && req.userRole === 'moderator') return res.status(403).json({ error: 'Offer is locked' });

  const {
    title = existing.title,
    description = existing.description,
    link = existing.link,
    is_active = existing.is_active,
    priority = existing.priority
  } = req.body || {};

  if (!title) return res.status(400).json({ error: 'Offer title is required' });

  db.prepare(`
    UPDATE casino_offers
    SET title = ?, description = ?, link = ?, is_active = ?, priority = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND user_id = ?
  `).run(title, description, link, is_active ? 1 : 0, Number(priority) || 100, id, req.userId);

  const row = db.prepare('SELECT * FROM casino_offers WHERE id = ? AND user_id = ?').get(id, req.userId);
  logAction(req, 'update', 'offer', id, row, 1);
  overlayHub.emitSnapshot(req.userId, 'offer_updated');
  res.json(row);
});

router.delete('/offers/:id', auth, requireModerator, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM casino_offers WHERE id = ? AND user_id = ?').get(id, req.userId);
  if (!existing) return res.status(404).json({ error: 'Offer not found' });
  if (existing.locked && req.userRole === 'moderator') return res.status(403).json({ error: 'Offer is locked' });

  db.prepare('DELETE FROM casino_offers WHERE id = ? AND user_id = ?').run(id, req.userId);
  logAction(req, 'delete', 'offer', id, existing, 1);
  overlayHub.emitSnapshot(req.userId, 'offer_deleted');
  res.json({ message: 'Deleted' });
});

router.patch('/offers/:id/lock', auth, requireModerator, (req, res) => {
  const id = Number(req.params.id);
  const { locked = 1 } = req.body || {};
  const existing = db.prepare('SELECT * FROM casino_offers WHERE id = ? AND user_id = ?').get(id, req.userId);
  if (!existing) return res.status(404).json({ error: 'Offer not found' });

  db.prepare('UPDATE casino_offers SET locked = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?')
    .run(locked ? 1 : 0, id, req.userId);

  const row = db.prepare('SELECT * FROM casino_offers WHERE id = ? AND user_id = ?').get(id, req.userId);
  logAction(req, 'lock', 'offer', id, row, 1);
  overlayHub.emitSnapshot(req.userId, 'offer_locked');
  res.json(row);
});

router.get('/sessions', auth, (req, res) => {
  const rows = getRecentSessions(req.userId, 100);
  res.json(rows);
});

router.post('/sessions/start', auth, requireOwnerAdmin, (req, res) => {
  try {
    const row = automation.startSession(req.userId, req.body || {});
    logAction(req, 'start', 'session', row?.id || null, row || {}, 1);
    overlayHub.emitSnapshot(req.userId, 'session_started');
    res.json(row);
  } catch (error) {
    res.status(400).json({ error: error.message || 'session_start_failed' });
  }
});

router.post('/sessions/end', auth, requireOwnerAdmin, (req, res) => {
  try {
    const row = automation.endSession(req.userId, req.body || {});
    logAction(req, 'end', 'session', row?.id || null, row || {}, 1);
    overlayHub.emitSnapshot(req.userId, 'session_ended');
    res.json(row);
  } catch (error) {
    res.status(400).json({ error: error.message || 'session_end_failed' });
  }
});

router.patch('/sessions/:id', auth, requireModerator, (req, res) => {
  try {
    const row = automation.updateSession(req.userId, { ...(req.body || {}), session_internal_id: Number(req.params.id) });
    logAction(req, 'update', 'session', row?.id || Number(req.params.id), row || req.body || {}, 1);
    overlayHub.emitSnapshot(req.userId, 'session_updated');
    res.json(row);
  } catch (error) {
    res.status(400).json({ error: error.message || 'session_update_failed' });
  }
});

router.post('/sessions/:id/finalize', auth, requireOwnerAdmin, (req, res) => {
  try {
    const row = automation.updateSession(req.userId, {
      ...(req.body || {}),
      session_internal_id: Number(req.params.id),
      finalized: 1
    });
    logAction(req, 'finalize', 'session', row?.id || Number(req.params.id), row || {}, 1);
    overlayHub.emitSnapshot(req.userId, 'session_finalized');
    res.json(row);
  } catch (error) {
    res.status(400).json({ error: error.message || 'session_finalize_failed' });
  }
});

router.get('/bets', auth, (req, res) => {
  const sessionId = req.query.session_id ? Number(req.query.session_id) : null;
  const slotId = req.query.slot_id ? Number(req.query.slot_id) : null;
  const rows = db.prepare(`
    SELECT id, user_id, session_id, slot_id, slot_name, provider, amount, win_amount, external_bet_id, source, created_at, updated_at
    FROM bets
    WHERE user_id = ?
      AND (? IS NULL OR session_id = ?)
      AND (? IS NULL OR slot_id = ?)
    ORDER BY id DESC
    LIMIT 500
  `).all(req.userId, sessionId, sessionId, slotId, slotId);
  res.json(rows);
});

router.post('/bets', auth, requireModerator, (req, res) => {
  try {
    const row = automation.applyBetEvent(req.userId, 'BET_PLACED', req.body || {}, 'dashboard');
    logAction(req, 'create', 'bet', row?.id || null, req.body || {}, 1);
    overlayHub.emitSnapshot(req.userId, 'bet_placed_manual');
    res.json({ ok: true, session: row });
  } catch (error) {
    res.status(400).json({ error: error.message || 'bet_create_failed' });
  }
});

router.patch('/bets/:id', auth, requireModerator, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM bets WHERE id = ? AND user_id = ?').get(id, req.userId);
  if (!existing) return res.status(404).json({ error: 'Bet not found' });

  const amount = req.body?.amount !== undefined ? Number(req.body.amount) : Number(existing.amount || 0);
  const winAmount = req.body?.win_amount !== undefined ? Number(req.body.win_amount) : Number(existing.win_amount || 0);
  const slotName = req.body?.slot_name !== undefined ? String(req.body.slot_name || '') : existing.slot_name;
  const provider = req.body?.provider !== undefined ? String(req.body.provider || '') : existing.provider;

  db.prepare(`
    UPDATE bets
    SET amount = ?, win_amount = ?, slot_name = ?, provider = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND user_id = ?
  `).run(amount, winAmount, slotName, provider, id, req.userId);

  automation.recalculateSessionById(existing.session_id);
  const row = db.prepare('SELECT * FROM bets WHERE id = ? AND user_id = ?').get(id, req.userId);
  logAction(req, 'update', 'bet', id, row, 1);
  overlayHub.emitSnapshot(req.userId, 'bet_updated');
  res.json(row);
});

router.delete('/bets/:id', auth, requireModerator, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM bets WHERE id = ? AND user_id = ?').get(id, req.userId);
  if (!existing) return res.status(404).json({ error: 'Bet not found' });
  db.prepare('DELETE FROM bets WHERE id = ? AND user_id = ?').run(id, req.userId);
  automation.recalculateSessionById(existing.session_id);
  logAction(req, 'delete', 'bet', id, existing, 1);
  overlayHub.emitSnapshot(req.userId, 'bet_deleted');
  res.json({ message: 'Deleted' });
});

router.get('/stats/performance', auth, (req, res) => {
  const stats = buildPerformanceStats(req.userId, {
    from: req.query.from || null,
    to: req.query.to || null,
    sessionId: req.query.session_id || null,
    slotId: req.query.slot_id || null
  });
  res.json(stats);
});

router.get('/rules', auth, (req, res) => {
  res.json(automation.getRules(req.userId));
});

router.put('/rules', auth, requireModerator, (req, res) => {
  automation.upsertRules(req.userId, req.body || {});
  logAction(req, 'update', 'rules', req.userId, req.body || {}, 1);
  res.json(automation.getRules(req.userId));
});

router.get('/mod-queue', auth, requireModerator, (req, res) => {
  res.json(automation.getModQueue(req.userId));
});

router.post('/mod-queue/:id/approve', auth, requireModerator, (req, res) => {
  try {
    const result = automation.resolveModQueue(req.userId, req.userId, Number(req.params.id), 'approve');
    logAction(req, 'approve', 'mod_queue', Number(req.params.id), result, 1);
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message || 'approve_failed' });
  }
});

router.post('/mod-queue/:id/reject', auth, requireModerator, (req, res) => {
  try {
    const result = automation.resolveModQueue(req.userId, req.userId, Number(req.params.id), 'reject');
    logAction(req, 'reject', 'mod_queue', Number(req.params.id), result, 1);
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message || 'reject_failed' });
  }
});

router.get('/audit', auth, requireModerator, (req, res) => {
  const rows = db.prepare('SELECT * FROM bot_logs WHERE user_id = ? ORDER BY timestamp DESC LIMIT 200').all(req.userId);
  res.json(rows);
});

module.exports = router;
