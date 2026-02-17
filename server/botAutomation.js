const crypto = require('crypto');
const db = require('./database');
const overlayHub = require('./overlayHub');

const EVENT_TYPES = [
  'SLOT_CHANGED',
  'SESSION_STARTED',
  'SESSION_UPDATED',
  'SESSION_ENDED',
  'BET_PLACED',
  'BET_RESULTED',
  'BONUS_PURCHASED',
  'BONUS_OPENED',
  'BONUS_RESULTED',
  'OFFER_CLICKED',
  'OFFER_ACTIVATED',
  'OFFER_DEACTIVATED',
  'THEME_CHANGED',
  'MOD_ACTION'
];

const DEFAULT_RULES = {
  SLOT_CHANGED: { enabled: 1, action_mode: 'auto' },
  SESSION_STARTED: { enabled: 1, action_mode: 'auto' },
  SESSION_UPDATED: { enabled: 1, action_mode: 'auto' },
  SESSION_ENDED: { enabled: 1, action_mode: 'auto' },
  BET_PLACED: { enabled: 1, action_mode: 'auto' },
  BET_RESULTED: { enabled: 1, action_mode: 'auto' },
  BONUS_PURCHASED: { enabled: 1, action_mode: 'auto' },
  BONUS_OPENED: { enabled: 1, action_mode: 'auto' },
  BONUS_RESULTED: { enabled: 1, action_mode: 'auto' },
  OFFER_CLICKED: { enabled: 1, action_mode: 'auto' },
  OFFER_ACTIVATED: { enabled: 1, action_mode: 'auto' },
  OFFER_DEACTIVATED: { enabled: 1, action_mode: 'auto' },
  THEME_CHANGED: { enabled: 1, action_mode: 'auto' },
  MOD_ACTION: { enabled: 1, action_mode: 'queue' }
};

const parseJsonSafe = (value, fallback) => {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch (_) {
    return fallback;
  }
};

const toNumberOrNull = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const ensureIngestToken = (userId) => {
  let row = db.prepare('SELECT token, revoked FROM bot_ingest_tokens WHERE user_id = ?').get(userId);
  if (!row) {
    const token = crypto.randomBytes(24).toString('hex');
    db.prepare('INSERT INTO bot_ingest_tokens (user_id, token, revoked, updated_at) VALUES (?, ?, 0, CURRENT_TIMESTAMP)').run(userId, token);
    row = { token, revoked: 0 };
  }
  return row;
};

const ensureRules = (userId) => {
  for (const [ruleKey, cfg] of Object.entries(DEFAULT_RULES)) {
    db.prepare(`
      INSERT INTO bot_rules (user_id, rule_key, enabled, action_mode, updated_at)
      VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(user_id, rule_key) DO NOTHING
    `).run(userId, ruleKey, cfg.enabled ? 1 : 0, cfg.action_mode);
  }
};

const getRules = (userId) => {
  ensureRules(userId);
  const rows = db.prepare('SELECT rule_key, enabled, action_mode FROM bot_rules WHERE user_id = ?').all(userId);
  const map = {};
  for (const row of rows) {
    map[row.rule_key] = { enabled: Number(row.enabled) === 1, action_mode: row.action_mode || 'auto' };
  }
  return map;
};

const upsertRules = (userId, rules) => {
  ensureRules(userId);
  for (const [ruleKey, cfg] of Object.entries(rules || {})) {
    if (!EVENT_TYPES.includes(ruleKey)) continue;
    const enabled = cfg?.enabled ? 1 : 0;
    const actionMode = ['auto', 'queue', 'off'].includes(cfg?.action_mode) ? cfg.action_mode : 'auto';
    db.prepare(`
      INSERT INTO bot_rules (user_id, rule_key, enabled, action_mode, updated_at)
      VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(user_id, rule_key) DO UPDATE SET
        enabled = excluded.enabled,
        action_mode = excluded.action_mode,
        updated_at = CURRENT_TIMESTAMP
    `).run(userId, ruleKey, enabled, actionMode);
  }
};

const isUncertainEvent = (payload) => {
  if (!payload || typeof payload !== 'object') return true;
  if (payload.uncertain === true) return true;
  if (payload.confidence !== undefined && Number(payload.confidence) < 0.7) return true;
  return false;
};

const getActiveSession = (userId) => db.prepare(`
  SELECT * FROM stream_sessions
  WHERE user_id = ? AND end_time IS NULL
  ORDER BY id DESC
  LIMIT 1
`).get(userId);

const getSessionByReference = (userId, payload = {}) => {
  if (payload.session_internal_id) {
    return db.prepare('SELECT * FROM stream_sessions WHERE id = ? AND user_id = ?').get(Number(payload.session_internal_id), userId);
  }
  if (payload.session_id || payload.external_id) {
    return db.prepare('SELECT * FROM stream_sessions WHERE user_id = ? AND external_id = ? ORDER BY id DESC LIMIT 1')
      .get(userId, String(payload.session_id || payload.external_id));
  }
  return getActiveSession(userId);
};

const recalculateSessionById = (sessionId) => {
  const session = db.prepare('SELECT * FROM stream_sessions WHERE id = ?').get(sessionId);
  if (!session) return null;

  const betsAgg = db.prepare(`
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
      COALESCE(SUM(result_win), 0) as bonus_win
    FROM bonushunts
    WHERE session_id = ?
  `).get(sessionId);

  const totalWager = Number(betsAgg.total_wager || 0);
  const totalWin = Number(betsAgg.total_win || 0);
  const bonusWin = Number(bonusAgg.bonus_win || 0);
  const startBalance = toNumberOrNull(session.start_balance);
  const endBalance = toNumberOrNull(session.end_balance);

  const computedByFlow = totalWin + bonusWin - totalWager;
  const totalProfitLoss = (startBalance !== null && endBalance !== null)
    ? (endBalance - startBalance)
    : computedByFlow;

  db.prepare(`
    UPDATE stream_sessions
    SET
      total_wager = ?,
      total_profit_loss = ?,
      number_of_bets = ?,
      number_of_bonuses = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(
    totalWager,
    totalProfitLoss,
    Number(betsAgg.count_bets || 0),
    Number(bonusAgg.count_bonus || 0),
    sessionId
  );

  return db.prepare('SELECT * FROM stream_sessions WHERE id = ?').get(sessionId);
};

const startSession = (userId, payload = {}) => {
  const current = getActiveSession(userId);
  if (current && payload.keep_existing) return current;

  if (current && !payload.keep_existing) {
    db.prepare(`
      UPDATE stream_sessions
      SET end_time = COALESCE(?, CURRENT_TIMESTAMP), end_balance = COALESCE(?, end_balance), updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND user_id = ?
    `).run(payload.previous_end_time || null, toNumberOrNull(payload.previous_end_balance), current.id, userId);
    recalculateSessionById(current.id);
  }

  const info = db.prepare(`
    INSERT INTO stream_sessions (
      user_id, external_id, start_time, start_balance, end_balance, updated_at
    ) VALUES (?, ?, COALESCE(?, CURRENT_TIMESTAMP), ?, ?, CURRENT_TIMESTAMP)
  `).run(
    userId,
    payload.session_id ? String(payload.session_id) : (payload.external_id ? String(payload.external_id) : null),
    payload.started_at || payload.start_time || null,
    toNumberOrNull(payload.start_balance ?? payload.balance),
    toNumberOrNull(payload.end_balance)
  );

  return recalculateSessionById(info.lastInsertRowid);
};

const updateSession = (userId, payload = {}) => {
  const session = getSessionByReference(userId, payload);
  if (!session) throw new Error('Session not found');

  const startBalance = payload.start_balance !== undefined ? toNumberOrNull(payload.start_balance) : session.start_balance;
  const endBalance = payload.end_balance !== undefined ? toNumberOrNull(payload.end_balance) : session.end_balance;
  const finalized = payload.finalized !== undefined ? (payload.finalized ? 1 : 0) : session.finalized;

  db.prepare(`
    UPDATE stream_sessions
    SET
      start_balance = ?,
      end_balance = ?,
      end_time = COALESCE(?, end_time),
      finalized = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND user_id = ?
  `).run(
    startBalance,
    endBalance,
    payload.end_time || payload.ended_at || null,
    finalized,
    session.id,
    userId
  );

  return recalculateSessionById(session.id);
};

const endSession = (userId, payload = {}) => {
  const session = getSessionByReference(userId, payload);
  if (!session) throw new Error('Session not found');

  db.prepare(`
    UPDATE stream_sessions
    SET
      end_time = COALESCE(?, CURRENT_TIMESTAMP),
      end_balance = COALESCE(?, end_balance),
      finalized = COALESCE(?, finalized),
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND user_id = ?
  `).run(
    payload.ended_at || payload.end_time || null,
    toNumberOrNull(payload.end_balance),
    payload.finalized !== undefined ? (payload.finalized ? 1 : 0) : null,
    session.id,
    userId
  );

  db.prepare(`
    INSERT INTO current_playing (user_id, slot_id, updated_at)
    VALUES (?, NULL, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET
      slot_id = NULL,
      updated_at = CURRENT_TIMESTAMP
  `).run(userId);

  return recalculateSessionById(session.id);
};

const applySlotChanged = (userId, payload) => {
  const name = payload.slot_name || payload.name || payload.game;
  if (!name) throw new Error('slot_name is required');

  const provider = payload.provider || '';
  const rtp = payload.rtp !== undefined && payload.rtp !== null ? Number(payload.rtp) : null;
  const volatility = payload.volatility || '';
  const maxWin = payload.max_win || payload.maxWin || '';

  db.prepare(`
    INSERT INTO slots (user_id, name, provider, rtp, volatility, max_win, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id, name) DO UPDATE SET
      provider = excluded.provider,
      rtp = excluded.rtp,
      volatility = excluded.volatility,
      max_win = excluded.max_win,
      updated_at = CURRENT_TIMESTAMP
  `).run(userId, name, provider, rtp, volatility, maxWin);

  const slot = db.prepare('SELECT id FROM slots WHERE user_id = ? AND name = ?').get(userId, name);
  db.prepare(`
    INSERT INTO current_playing (user_id, slot_id, updated_at)
    VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET
      slot_id = excluded.slot_id,
      updated_at = CURRENT_TIMESTAMP
  `).run(userId, slot.id);
};

const resolveSlotForBet = (userId, payload) => {
  if (payload.slot_id) {
    const slot = db.prepare('SELECT * FROM slots WHERE id = ? AND user_id = ?').get(Number(payload.slot_id), userId);
    if (slot) return slot;
  }

  const name = payload.slot_name || payload.name || payload.game;
  if (!name) return null;
  const provider = payload.provider || '';

  db.prepare(`
    INSERT INTO slots (user_id, name, provider, updated_at)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id, name) DO UPDATE SET
      provider = COALESCE(NULLIF(excluded.provider, ''), slots.provider),
      updated_at = CURRENT_TIMESTAMP
  `).run(userId, name, provider);

  return db.prepare('SELECT * FROM slots WHERE user_id = ? AND name = ?').get(userId, name);
};

const ensureSessionForBet = (userId, payload) => {
  const explicit = getSessionByReference(userId, payload);
  if (explicit) return explicit;
  return startSession(userId, {
    session_id: payload.session_id || payload.external_id || null,
    started_at: payload.timestamp || null,
    start_balance: payload.balance ?? payload.start_balance ?? null,
    keep_existing: false
  });
};

const applyBetEvent = (userId, eventType, payload, source = 'extension') => {
  const session = ensureSessionForBet(userId, payload);
  const slot = resolveSlotForBet(userId, payload);
  const amount = toNumberOrNull(payload.amount ?? payload.bet_amount) ?? 0;
  const winAmount = toNumberOrNull(payload.win_amount ?? payload.win) ?? 0;
  const externalBetId = payload.bet_id || payload.round_id || payload.external_bet_id || null;
  const provider = payload.provider || slot?.provider || '';
  const timestamp = payload.timestamp || null;

  const existingByExternal = externalBetId
    ? db.prepare('SELECT * FROM bets WHERE user_id = ? AND external_bet_id = ?').get(userId, String(externalBetId))
    : null;

  if (existingByExternal) {
    db.prepare(`
      UPDATE bets
      SET
        session_id = ?,
        slot_id = ?,
        slot_name = ?,
        provider = ?,
        amount = CASE WHEN ? = 'BET_RESULTED' AND amount = 0 THEN ? ELSE amount END,
        win_amount = CASE WHEN ? = 'BET_RESULTED' THEN ? ELSE win_amount END,
        source = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND user_id = ?
    `).run(
      session.id,
      slot?.id || null,
      slot?.name || payload.slot_name || payload.name || payload.game || null,
      provider,
      eventType,
      amount,
      eventType,
      winAmount,
      source,
      existingByExternal.id,
      userId
    );
    return recalculateSessionById(session.id);
  }

  db.prepare(`
    INSERT INTO bets (
      user_id, session_id, slot_id, slot_name, provider, amount, win_amount, external_bet_id, source, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP), CURRENT_TIMESTAMP)
  `).run(
    userId,
    session.id,
    slot?.id || null,
    slot?.name || payload.slot_name || payload.name || payload.game || null,
    provider,
    amount,
    eventType === 'BET_RESULTED' ? winAmount : (toNumberOrNull(payload.win_amount) ?? 0),
    externalBetId ? String(externalBetId) : null,
    source,
    timestamp
  );

  return recalculateSessionById(session.id);
};

const resolveHuntRow = (userId, payload) => {
  if (payload.bonushunt_id) {
    return db.prepare('SELECT * FROM bonushunts WHERE id = ? AND user_id = ?').get(Number(payload.bonushunt_id), userId);
  }
  if (payload.title) {
    return db.prepare('SELECT * FROM bonushunts WHERE user_id = ? AND title = ? ORDER BY id DESC').get(userId, payload.title);
  }
  return null;
};

const applyBonusEvent = (userId, eventType, payload) => {
  const title = payload.title || payload.bonus_title || 'Bonushunt';
  const buyIn = payload.buy_in !== undefined && payload.buy_in !== null ? Number(payload.buy_in) : 0;
  const activeSession = getActiveSession(userId);

  let row = resolveHuntRow(userId, payload);

  if (!row) {
    const info = db.prepare(`
      INSERT INTO bonushunts (user_id, title, status, buy_in, notes, session_id, updated_at)
      VALUES (?, ?, 'open', ?, ?, ?, CURRENT_TIMESTAMP)
    `).run(userId, title, buyIn, payload.notes || '', activeSession?.id || null);
    row = db.prepare('SELECT * FROM bonushunts WHERE id = ?').get(info.lastInsertRowid);
  }

  let status = row.status;
  if (eventType === 'BONUS_PURCHASED' || eventType === 'BONUS_OPENED') status = 'active';
  if (eventType === 'BONUS_RESULTED') status = 'completed';

  const resultWin = eventType === 'BONUS_RESULTED'
    ? (toNumberOrNull(payload.win_amount ?? payload.result_win) ?? row.result_win ?? 0)
    : (row.result_win || 0);
  const resultMultiplier = eventType === 'BONUS_RESULTED'
    ? (toNumberOrNull(payload.multiplier ?? payload.result_multiplier) ?? row.result_multiplier ?? 0)
    : (row.result_multiplier || 0);

  const sessionId = row.session_id || activeSession?.id || null;
  const notes = payload.notes || row.notes || '';

  db.prepare(`
    UPDATE bonushunts
    SET
      status = ?,
      buy_in = ?,
      notes = ?,
      session_id = ?,
      result_win = ?,
      result_multiplier = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND user_id = ?
  `).run(status, buyIn || row.buy_in || 0, notes, sessionId, resultWin, resultMultiplier, row.id, userId);

  if (sessionId) recalculateSessionById(sessionId);
};

const applyOfferEvent = (userId, eventType, payload) => {
  const offerId = payload.offer_id ? Number(payload.offer_id) : null;
  const title = payload.title || payload.offer_title || null;

  let offer = null;
  if (offerId) offer = db.prepare('SELECT * FROM casino_offers WHERE id = ? AND user_id = ?').get(offerId, userId);
  if (!offer && title) offer = db.prepare('SELECT * FROM casino_offers WHERE user_id = ? AND title = ? ORDER BY id DESC').get(userId, title);

  if (!offer && eventType !== 'OFFER_CLICKED') {
    if (!title) throw new Error('Offer not found and no title provided');
    const info = db.prepare(`
      INSERT INTO casino_offers (user_id, title, description, link, is_active, priority, updated_at)
      VALUES (?, ?, ?, ?, 1, ?, CURRENT_TIMESTAMP)
    `).run(userId, title, payload.description || '', payload.link || '', Number(payload.priority) || 100);
    offer = db.prepare('SELECT * FROM casino_offers WHERE id = ?').get(info.lastInsertRowid);
  }

  if (!offer) return;

  if (eventType === 'OFFER_ACTIVATED' || eventType === 'OFFER_DEACTIVATED') {
    const active = eventType === 'OFFER_ACTIVATED' ? 1 : 0;
    db.prepare('UPDATE casino_offers SET is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?').run(active, offer.id, userId);
  }

  if (eventType === 'OFFER_CLICKED') {
    const sessionKey = payload.session_key || null;
    const ip = payload.ip || null;
    const userAgent = payload.user_agent || payload.userAgent || null;
    db.prepare('INSERT INTO offer_clicks (user_id, offer_id, session_key, ip, user_agent) VALUES (?, ?, ?, ?, ?)')
      .run(userId, offer.id, sessionKey, ip, userAgent);
  }
};

const applyThemeChanged = (userId, payload) => {
  const website = db.prepare('SELECT * FROM websites WHERE user_id = ?').get(userId) || {};
  db.prepare(`
    INSERT INTO websites (
      user_id, display_name, main_color, background_color, nav_color, footer_color,
      overlay_scale, overlay_background_mode, overlay_layout, overlay_font_family
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      main_color = excluded.main_color,
      background_color = excluded.background_color,
      nav_color = excluded.nav_color,
      footer_color = excluded.footer_color,
      overlay_scale = excluded.overlay_scale,
      overlay_background_mode = excluded.overlay_background_mode,
      overlay_layout = excluded.overlay_layout,
      overlay_font_family = excluded.overlay_font_family
  `).run(
    userId,
    website.display_name || payload.display_name || 'Dealforge',
    payload.main_color || website.main_color || '#3b82f6',
    payload.background_color || website.background_color || '#F5F9FF',
    payload.nav_color || website.nav_color || '#FFFFFF',
    payload.footer_color || website.footer_color || '#0B0C10',
    payload.overlay_scale || website.overlay_scale || 'medium',
    payload.overlay_background_mode || website.overlay_background_mode || 'transparent',
    payload.overlay_layout || website.overlay_layout || 'normal',
    payload.overlay_font_family || website.overlay_font_family || 'inherit'
  );
};

const applyEvent = (eventRow) => {
  const payload = typeof eventRow.payload === 'string' ? parseJsonSafe(eventRow.payload, {}) : (eventRow.payload || {});
  const userId = eventRow.user_id;

  if (eventRow.event_type === 'SLOT_CHANGED') applySlotChanged(userId, payload);
  else if (eventRow.event_type === 'SESSION_STARTED') startSession(userId, payload);
  else if (eventRow.event_type === 'SESSION_UPDATED') updateSession(userId, payload);
  else if (eventRow.event_type === 'SESSION_ENDED') endSession(userId, payload);
  else if (eventRow.event_type === 'BET_PLACED' || eventRow.event_type === 'BET_RESULTED') applyBetEvent(userId, eventRow.event_type, payload, eventRow.source || 'extension');
  else if (eventRow.event_type === 'BONUS_PURCHASED' || eventRow.event_type === 'BONUS_OPENED' || eventRow.event_type === 'BONUS_RESULTED') applyBonusEvent(userId, eventRow.event_type, payload);
  else if (eventRow.event_type === 'OFFER_CLICKED' || eventRow.event_type === 'OFFER_ACTIVATED' || eventRow.event_type === 'OFFER_DEACTIVATED') applyOfferEvent(userId, eventRow.event_type, payload);
  else if (eventRow.event_type === 'THEME_CHANGED') applyThemeChanged(userId, payload);
  else if (eventRow.event_type === 'MOD_ACTION') {
    // Explicitly queued by default; if processed directly, just log it.
  }
};

const queueEvent = (userId, eventType, payload, source, eventUid, nonce) => {
  const info = db.prepare(`
    INSERT INTO bot_events (user_id, event_uid, nonce, event_type, payload, source, status)
    VALUES (?, ?, ?, ?, ?, ?, 'received')
  `).run(userId, eventUid, nonce, eventType, JSON.stringify(payload || {}), source || 'extension');

  db.prepare(`
    INSERT INTO bot_event_queue (event_id, user_id, status, next_attempt_at, updated_at)
    VALUES (?, ?, 'pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
  `).run(info.lastInsertRowid, userId);

  return info.lastInsertRowid;
};

const decideRouting = (userId, eventType, payload) => {
  const rules = getRules(userId);
  const rule = rules[eventType] || { enabled: true, action_mode: 'auto' };

  if (!rule.enabled || rule.action_mode === 'off') {
    return { route: 'drop', reason: 'rule_off' };
  }
  if (isUncertainEvent(payload)) {
    return { route: 'mod_queue', reason: 'uncertain_event' };
  }
  if (rule.action_mode === 'queue') {
    return { route: 'mod_queue', reason: 'rule_queue_mode' };
  }
  return { route: 'auto', reason: 'rule_auto' };
};

const pushToModQueue = (userId, eventId, eventType, payload, reason) => {
  db.prepare(`
    INSERT INTO bot_mod_queue (user_id, event_id, event_type, payload, reason, status)
    VALUES (?, ?, ?, ?, ?, 'pending')
  `).run(userId, eventId, eventType, JSON.stringify(payload || {}), reason || 'manual_review');

  db.prepare('UPDATE bot_events SET status = ? WHERE id = ?').run('queued_for_mod', eventId);
  db.prepare('UPDATE bot_event_queue SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE event_id = ?').run('done', eventId);
};

const processQueuedEvent = (queueRow) => {
  const eventRow = db.prepare('SELECT * FROM bot_events WHERE id = ?').get(queueRow.event_id);
  if (!eventRow) {
    db.prepare('UPDATE bot_event_queue SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run('failed', queueRow.id);
    return;
  }

  if (eventRow.processed_at) {
    db.prepare('UPDATE bot_event_queue SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run('done', queueRow.id);
    return;
  }

  const payload = parseJsonSafe(eventRow.payload, {});
  const routing = decideRouting(eventRow.user_id, eventRow.event_type, payload);

  if (routing.route === 'drop') {
    db.prepare('UPDATE bot_events SET status = ?, processed_at = CURRENT_TIMESTAMP WHERE id = ?').run('ignored', eventRow.id);
    db.prepare('UPDATE bot_event_queue SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run('done', queueRow.id);
    return;
  }

  if (routing.route === 'mod_queue') {
    pushToModQueue(eventRow.user_id, eventRow.id, eventRow.event_type, payload, routing.reason);
    overlayHub.emitSnapshot(eventRow.user_id, 'mod_queue_update');
    return;
  }

  try {
    applyEvent(eventRow);
    db.prepare('UPDATE bot_events SET status = ?, processed_at = CURRENT_TIMESTAMP WHERE id = ?').run('processed', eventRow.id);
    db.prepare('UPDATE bot_event_queue SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run('done', queueRow.id);
    overlayHub.emitSnapshot(eventRow.user_id, `event_${eventRow.event_type.toLowerCase()}`);
  } catch (error) {
    const nextRetry = queueRow.retry_count + 1;
    const fail = nextRetry >= 5;
    db.prepare('UPDATE bot_events SET status = ?, error = ? WHERE id = ?').run(fail ? 'failed' : 'retrying', String(error.message || error), eventRow.id);
    db.prepare(`
      UPDATE bot_event_queue
      SET status = ?, retry_count = ?, last_error = ?, next_attempt_at = datetime('now', '+10 seconds'), updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(fail ? 'failed' : 'pending', nextRetry, String(error.message || error), queueRow.id);
  }
};

const runQueueBatch = (batchSize = 20) => {
  const rows = db.prepare(`
    SELECT * FROM bot_event_queue
    WHERE status = 'pending' AND next_attempt_at <= CURRENT_TIMESTAMP
    ORDER BY id ASC
    LIMIT ?
  `).all(batchSize);

  for (const row of rows) {
    const locked = db.prepare("UPDATE bot_event_queue SET status = 'processing', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'pending'").run(row.id);
    if (locked.changes === 0) continue;

    const fresh = db.prepare('SELECT * FROM bot_event_queue WHERE id = ?').get(row.id);
    processQueuedEvent(fresh);
  }
};

const getModQueue = (userId) => db.prepare('SELECT * FROM bot_mod_queue WHERE user_id = ? AND status = ? ORDER BY id ASC').all(userId, 'pending');

const resolveModQueue = (userId, modUserId, queueId, action) => {
  const row = db.prepare('SELECT * FROM bot_mod_queue WHERE id = ? AND user_id = ?').get(queueId, userId);
  if (!row || row.status !== 'pending') throw new Error('Queue entry not found');

  if (action === 'reject') {
    db.prepare('UPDATE bot_mod_queue SET status = ?, resolved_at = CURRENT_TIMESTAMP, resolved_by = ? WHERE id = ?').run('rejected', modUserId, queueId);
    db.prepare('UPDATE bot_events SET status = ?, processed_at = CURRENT_TIMESTAMP WHERE id = ?').run('rejected', row.event_id);
    return { status: 'rejected' };
  }

  const eventRow = db.prepare('SELECT * FROM bot_events WHERE id = ? AND user_id = ?').get(row.event_id, userId);
  if (!eventRow) throw new Error('Related event not found');

  applyEvent(eventRow);
  db.prepare('UPDATE bot_mod_queue SET status = ?, resolved_at = CURRENT_TIMESTAMP, resolved_by = ? WHERE id = ?').run('approved', modUserId, queueId);
  db.prepare('UPDATE bot_events SET status = ?, processed_at = CURRENT_TIMESTAMP WHERE id = ?').run('processed', row.event_id);
  overlayHub.emitSnapshot(userId, `mod_queue_${action}`);
  return { status: 'approved' };
};

module.exports = {
  EVENT_TYPES,
  DEFAULT_RULES,
  ensureIngestToken,
  ensureRules,
  getRules,
  upsertRules,
  queueEvent,
  runQueueBatch,
  getModQueue,
  resolveModQueue,
  getActiveSession,
  startSession,
  updateSession,
  endSession,
  recalculateSessionById,
  applyBetEvent
};
