const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, '..', 'dealforge.db'));

// Initialize tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT DEFAULT 'owner',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS deals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    link TEXT NOT NULL,
    code TEXT NOT NULL,
    description TEXT NOT NULL,
    image TEXT,
    platforms TEXT DEFAULT '[]',
    status TEXT DEFAULT 'active',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id)
  );

  CREATE TABLE IF NOT EXISTS websites (
    user_id INTEGER PRIMARY KEY,
    main_color TEXT DEFAULT '#3b82f6',
    accent_color TEXT DEFAULT '#2563eb',
    background_color TEXT DEFAULT '#F5F9FF',
    nav_color TEXT DEFAULT '#FFFFFF',
    footer_color TEXT DEFAULT '#0B0C10',
    background_type TEXT DEFAULT 'color',
    background_image_url TEXT,
    background_video_url TEXT,
    enable_animations INTEGER DEFAULT 1,
    animation_preset TEXT DEFAULT 'soft',
    section_styles TEXT DEFAULT '{}',
    overlay_scale TEXT DEFAULT 'medium',
    overlay_background_mode TEXT DEFAULT 'transparent',
    overlay_layout TEXT DEFAULT 'normal',
    overlay_font_family TEXT DEFAULT 'inherit',
    overlay_configs TEXT DEFAULT '{}',
    show_nav INTEGER DEFAULT 1,
    sections TEXT DEFAULT '["deals", "about", "contact"]',
    show_footer INTEGER DEFAULT 1,
    footer_text TEXT DEFAULT '© Dealforge',
    display_name TEXT,
    about_text TEXT DEFAULT 'Willkommen auf meiner Deal-Seite!',
    giveaway_text TEXT DEFAULT 'Hier findest du aktuelle Giveaways und Teilnahmeinfos.',
    hunt_text TEXT DEFAULT 'Hier laeuft die aktuelle Hunt mit allen wichtigen Details.',
    content_blocks TEXT DEFAULT '[]',
    contact_email TEXT,
    show_deal_images INTEGER DEFAULT 1,
    is_active INTEGER DEFAULT 1,
    FOREIGN KEY (user_id) REFERENCES users (id)
  );

  CREATE TABLE IF NOT EXISTS clicks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    deal_id INTEGER NOT NULL,
    platform TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (deal_id) REFERENCES deals (id)
  );

  CREATE TABLE IF NOT EXISTS bonushunts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    status TEXT DEFAULT 'open',
    buy_in REAL DEFAULT 0,
    notes TEXT,
    session_id INTEGER,
    result_win REAL DEFAULT 0,
    result_multiplier REAL DEFAULT 0,
    locked INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id)
  );

  CREATE TABLE IF NOT EXISTS slots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    provider TEXT,
    rtp REAL,
    volatility TEXT,
    max_win TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, name),
    FOREIGN KEY (user_id) REFERENCES users (id)
  );

  CREATE TABLE IF NOT EXISTS current_playing (
    user_id INTEGER PRIMARY KEY,
    slot_id INTEGER,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id),
    FOREIGN KEY (slot_id) REFERENCES slots (id)
  );

  CREATE TABLE IF NOT EXISTS casino_offers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    link TEXT,
    is_active INTEGER DEFAULT 1,
    priority INTEGER DEFAULT 100,
    locked INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id)
  );

  CREATE TABLE IF NOT EXISTS overlay_tokens (
    user_id INTEGER PRIMARY KEY,
    token TEXT NOT NULL,
    revoked INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id)
  );

  CREATE TABLE IF NOT EXISTS offer_clicks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    offer_id INTEGER NOT NULL,
    session_key TEXT,
    ip TEXT,
    user_agent TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id),
    FOREIGN KEY (offer_id) REFERENCES casino_offers (id)
  );

  CREATE TABLE IF NOT EXISTS bot_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id INTEGER,
    payload TEXT,
    source_ip TEXT,
    actor_role TEXT,
    reversible INTEGER DEFAULT 1,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id)
  );

  CREATE TABLE IF NOT EXISTS bot_ingest_tokens (
    user_id INTEGER PRIMARY KEY,
    token TEXT NOT NULL,
    revoked INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id)
  );

  CREATE TABLE IF NOT EXISTS bot_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    rule_key TEXT NOT NULL,
    enabled INTEGER DEFAULT 1,
    action_mode TEXT DEFAULT 'auto',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, rule_key),
    FOREIGN KEY (user_id) REFERENCES users (id)
  );

  CREATE TABLE IF NOT EXISTS bot_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    event_uid TEXT NOT NULL,
    nonce TEXT NOT NULL,
    event_type TEXT NOT NULL,
    payload TEXT NOT NULL,
    source TEXT DEFAULT 'extension',
    received_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    processed_at DATETIME,
    status TEXT DEFAULT 'received',
    error TEXT,
    UNIQUE(user_id, event_uid),
    UNIQUE(user_id, nonce),
    FOREIGN KEY (user_id) REFERENCES users (id)
  );

  CREATE TABLE IF NOT EXISTS bot_event_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL UNIQUE,
    user_id INTEGER NOT NULL,
    status TEXT DEFAULT 'pending',
    retry_count INTEGER DEFAULT 0,
    last_error TEXT,
    next_attempt_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (event_id) REFERENCES bot_events (id),
    FOREIGN KEY (user_id) REFERENCES users (id)
  );

  CREATE TABLE IF NOT EXISTS bot_mod_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    event_id INTEGER NOT NULL,
    event_type TEXT NOT NULL,
    payload TEXT NOT NULL,
    reason TEXT,
    status TEXT DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    resolved_at DATETIME,
    resolved_by INTEGER,
    FOREIGN KEY (user_id) REFERENCES users (id),
    FOREIGN KEY (event_id) REFERENCES bot_events (id),
    FOREIGN KEY (resolved_by) REFERENCES users (id)
  );

  CREATE TABLE IF NOT EXISTS stream_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    external_id TEXT,
    start_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    end_time DATETIME,
    start_balance REAL,
    end_balance REAL,
    total_wager REAL DEFAULT 0,
    total_profit_loss REAL DEFAULT 0,
    number_of_bets INTEGER DEFAULT 0,
    number_of_bonuses INTEGER DEFAULT 0,
    finalized INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, external_id),
    FOREIGN KEY (user_id) REFERENCES users (id)
  );

  CREATE TABLE IF NOT EXISTS bets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    session_id INTEGER NOT NULL,
    slot_id INTEGER,
    slot_name TEXT,
    provider TEXT,
    amount REAL NOT NULL DEFAULT 0,
    win_amount REAL DEFAULT 0,
    external_bet_id TEXT,
    source TEXT DEFAULT 'extension',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, external_bet_id),
    FOREIGN KEY (user_id) REFERENCES users (id),
    FOREIGN KEY (session_id) REFERENCES stream_sessions (id),
    FOREIGN KEY (slot_id) REFERENCES slots (id)
  );
`);

// Migration for existing databases
try { db.exec("ALTER TABLE users ADD COLUMN role TEXT DEFAULT 'owner'"); } catch (e) {}
try { db.exec("ALTER TABLE deals ADD COLUMN platforms TEXT DEFAULT '[]'"); } catch (e) {}
try { db.exec("ALTER TABLE websites ADD COLUMN about_text TEXT DEFAULT 'Willkommen auf meiner Deal-Seite!'"); } catch (e) {}
try { db.exec("ALTER TABLE websites ADD COLUMN contact_email TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE websites ADD COLUMN giveaway_text TEXT DEFAULT 'Hier findest du aktuelle Giveaways und Teilnahmeinfos.'"); } catch (e) {}
try { db.exec("ALTER TABLE websites ADD COLUMN hunt_text TEXT DEFAULT 'Hier laeuft die aktuelle Hunt mit allen wichtigen Details.'"); } catch (e) {}
try { db.exec("ALTER TABLE websites ADD COLUMN content_blocks TEXT DEFAULT '[]'"); } catch (e) {}
try { db.exec("ALTER TABLE websites ADD COLUMN background_color TEXT DEFAULT '#F5F9FF'"); } catch (e) {}
try { db.exec("ALTER TABLE websites ADD COLUMN nav_color TEXT DEFAULT '#FFFFFF'"); } catch (e) {}
try { db.exec("ALTER TABLE websites ADD COLUMN footer_color TEXT DEFAULT '#0B0C10'"); } catch (e) {}
try { db.exec("ALTER TABLE websites ADD COLUMN background_type TEXT DEFAULT 'color'"); } catch (e) {}
try { db.exec("ALTER TABLE websites ADD COLUMN background_image_url TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE websites ADD COLUMN background_video_url TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE websites ADD COLUMN enable_animations INTEGER DEFAULT 1"); } catch (e) {}
try { db.exec("ALTER TABLE websites ADD COLUMN animation_preset TEXT DEFAULT 'soft'"); } catch (e) {}
try { db.exec("ALTER TABLE websites ADD COLUMN section_styles TEXT DEFAULT '{}'"); } catch (e) {}
try { db.exec("ALTER TABLE websites ADD COLUMN overlay_scale TEXT DEFAULT 'medium'"); } catch (e) {}
try { db.exec("ALTER TABLE websites ADD COLUMN overlay_background_mode TEXT DEFAULT 'transparent'"); } catch (e) {}
try { db.exec("ALTER TABLE websites ADD COLUMN overlay_layout TEXT DEFAULT 'normal'"); } catch (e) {}
try { db.exec("ALTER TABLE websites ADD COLUMN overlay_font_family TEXT DEFAULT 'inherit'"); } catch (e) {}
try { db.exec("ALTER TABLE websites ADD COLUMN overlay_configs TEXT DEFAULT '{}'"); } catch (e) {}
try { db.exec("ALTER TABLE bot_logs ADD COLUMN source_ip TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE bot_logs ADD COLUMN actor_role TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE bot_logs ADD COLUMN reversible INTEGER DEFAULT 1"); } catch (e) {}
try { db.exec("ALTER TABLE bonushunts ADD COLUMN session_id INTEGER"); } catch (e) {}
try { db.exec("ALTER TABLE bonushunts ADD COLUMN result_win REAL DEFAULT 0"); } catch (e) {}
try { db.exec("ALTER TABLE bonushunts ADD COLUMN result_multiplier REAL DEFAULT 0"); } catch (e) {}
try { db.exec("ALTER TABLE stream_sessions ADD COLUMN external_id TEXT"); } catch (e) {}
try { db.exec("ALTER TABLE stream_sessions ADD COLUMN finalized INTEGER DEFAULT 0"); } catch (e) {}
try { db.exec("ALTER TABLE bets ADD COLUMN external_bet_id TEXT"); } catch (e) {}

module.exports = db;
