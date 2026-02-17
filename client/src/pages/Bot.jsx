import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Plus, Trash2, Save, Lock, Unlock, Copy, RefreshCw, Ban, Check, X, CircleHelp } from 'lucide-react';
import BotHelpModal from '../components/BotHelpModal';

const emptyHunt = { title: '', status: 'open', buy_in: 0, notes: '' };
const emptySlot = { name: '', provider: '', rtp: '', volatility: '', max_win: '' };
const emptyOffer = { title: '', description: '', link: '', is_active: 1, priority: 100 };
const emptyBet = { amount: 0, win_amount: 0, slot_name: '', provider: '' };
const overlayTypeOrder = ['bonushunt', 'nowplaying', 'offers', 'wager', 'profitloss'];

const defaultOverlayEditorConfig = () => ({
  preset: 'clean',
  variant: 'normal',
  alignment: 'left',
  scale: 1,
  background: { enabled: true, opacity: 0.55 },
  colors: { primary: '#3b82f6', accent: '#22c55e', text: '#f8fafc', background: '#0f172a' },
  toggles: { showRtp: true, showVolatility: true, showMaxWin: true, showProvider: true },
  typography: { fontSize: 13, fontWeight: 700 }
});

const defaultOverlayEditorConfigs = () => ({
  bonushunt: defaultOverlayEditorConfig(),
  nowplaying: defaultOverlayEditorConfig(),
  offers: defaultOverlayEditorConfig(),
  wager: defaultOverlayEditorConfig(),
  profitloss: defaultOverlayEditorConfig()
});

const mergeOverlayEditorConfig = (value, fallback) => {
  const source = value || {};
  return {
    ...fallback,
    ...source,
    background: { ...fallback.background, ...(source.background || {}) },
    colors: { ...fallback.colors, ...(source.colors || {}) },
    toggles: { ...fallback.toggles, ...(source.toggles || {}) },
    typography: { ...fallback.typography, ...(source.typography || {}) }
  };
};

const eventTypeOrder = [
  'SLOT_CHANGED','SESSION_STARTED','SESSION_UPDATED','SESSION_ENDED','BET_PLACED','BET_RESULTED','BONUS_PURCHASED','BONUS_OPENED','BONUS_RESULTED',
  'OFFER_CLICKED','OFFER_ACTIVATED','OFFER_DEACTIVATED','THEME_CHANGED','MOD_ACTION'
];

const Bot = () => {
  const { api, user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [permissions, setPermissions] = useState({ role: user?.role || 'owner', canModerate: true });
  const [overlay, setOverlay] = useState({ token: null, revoked: false, settings: { overlay_scale: 'medium', overlay_background_mode: 'transparent', overlay_layout: 'normal', overlay_font_family: 'inherit' } });
  const [ingest, setIngest] = useState({ token: null, revoked: false });
  const [rules, setRules] = useState({});
  const [modQueueCount, setModQueueCount] = useState(0);
  const [eventSchema, setEventSchema] = useState({ eventTypes: [], payloadExamples: {} });

  const [hunts, setHunts] = useState([]);
  const [slots, setSlots] = useState([]);
  const [currentPlaying, setCurrentPlaying] = useState(null);
  const [offers, setOffers] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [bets, setBets] = useState([]);
  const [stats, setStats] = useState({ slotPerformance: [], bonushuntPerformance: {}, sessionPerformance: [] });
  const [audit, setAudit] = useState([]);
  const [modQueue, setModQueue] = useState([]);

  const [huntForm, setHuntForm] = useState(emptyHunt);
  const [slotForm, setSlotForm] = useState(emptySlot);
  const [offerForm, setOfferForm] = useState(emptyOffer);
  const [betForm, setBetForm] = useState(emptyBet);
  const [sessionStartBalance, setSessionStartBalance] = useState('');
  const [sessionEndBalance, setSessionEndBalance] = useState('');
  const [statsFilter, setStatsFilter] = useState({ from: '', to: '', session_id: '', slot_id: '' });
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [betSlotId, setBetSlotId] = useState('');
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [overlayEditorType, setOverlayEditorType] = useState('bonushunt');
  const [overlayConfigs, setOverlayConfigs] = useState(defaultOverlayEditorConfigs());

  const canModerate = permissions?.canModerate;
  const canManageSessions = permissions?.canManageSessions;

  const fetchAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [summaryRes, auditRes, modQueueRes, schemaRes] = await Promise.all([
        api.get('/bot/summary'),
        api.get('/bot/audit').catch(() => ({ data: [] })),
        api.get('/bot/mod-queue').catch(() => ({ data: [] })),
        api.get('/bot/events/schema').catch(() => ({ data: { eventTypes: [], payloadExamples: {} } }))
      ]);

      const data = summaryRes.data;
      setHunts(data.bonushunts || []);
      setSlots(data.slots || []);
      setCurrentPlaying(data.currentPlaying || null);
      setOffers(data.offers || []);
      setSessions(data.sessions || []);
      setActiveSession(data.activeSession || null);
      setBets(data.recentBets || []);
      setStats(data.stats || { slotPerformance: [], bonushuntPerformance: {}, sessionPerformance: [] });
      setPermissions(data.permissions || { role: user?.role || 'owner', canModerate: true, canManageSessions: true });
      setOverlay(data.overlay || { token: null, revoked: true, settings: { overlay_scale: 'medium', overlay_background_mode: 'transparent', overlay_layout: 'normal', overlay_font_family: 'inherit' } });
      setOverlayConfigs({
        bonushunt: mergeOverlayEditorConfig(data.overlay?.configs?.bonushunt, defaultOverlayEditorConfig()),
        nowplaying: mergeOverlayEditorConfig(data.overlay?.configs?.nowplaying, defaultOverlayEditorConfig()),
        offers: mergeOverlayEditorConfig(data.overlay?.configs?.offers, defaultOverlayEditorConfig()),
        wager: mergeOverlayEditorConfig(data.overlay?.configs?.wager, defaultOverlayEditorConfig()),
        profitloss: mergeOverlayEditorConfig(data.overlay?.configs?.profitloss, defaultOverlayEditorConfig())
      });
      setIngest(data.ingest || { token: null, revoked: true });
      setRules(data.rules || {});
      setModQueueCount(data.modQueueCount || 0);
      setSelectedSlotId(data.currentPlaying?.slot_id ? String(data.currentPlaying.slot_id) : '');
      setAudit(auditRes.data || []);
      setModQueue(modQueueRes.data || []);
      setEventSchema(schemaRes.data || { eventTypes: [], payloadExamples: {} });
    } catch (err) {
      setError(err.response?.data?.error || 'Bot-Daten konnten nicht geladen werden.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const baseOverlayUrl = useMemo(() => {
    if (!overlay?.token || overlay?.revoked) return null;
    const apiBase = api?.defaults?.baseURL || '/api';
    try {
      const apiUrl = new URL(apiBase, window.location.origin);
      return `${apiUrl.origin}/overlay`;
    } catch (_) {
      return `${window.location.origin}/overlay`;
    }
  }, [api, overlay]);

  const overlayLinks = useMemo(() => {
    if (!baseOverlayUrl || !overlay?.token) return {};
    const token = encodeURIComponent(overlay.token);
    return overlayTypeOrder.reduce((acc, type) => {
      acc[type] = `${baseOverlayUrl}/${type}?token=${token}`;
      return acc;
    }, {});
  }, [baseOverlayUrl, overlay]);

  const selectedOverlayConfig = overlayConfigs[overlayEditorType] || defaultOverlayEditorConfig();

  const copy = async (text) => {
    await navigator.clipboard.writeText(text);
  };

  const withRefresh = async (fn) => {
    try {
      await fn();
      await fetchAll();
    } catch (err) {
      alert(err.response?.data?.error || 'Aktion fehlgeschlagen');
    }
  };

  const createHunt = async (e) => {
    e.preventDefault();
    await withRefresh(async () => {
      await api.post('/bot/bonushunts', huntForm);
      setHuntForm(emptyHunt);
    });
  };

  const updateHuntStatus = async (id, status) => {
    const target = hunts.find((h) => h.id === id);
    if (!target) return;
    await withRefresh(() => api.put(`/bot/bonushunts/${id}`, { ...target, status }));
  };

  const toggleHuntLock = async (id, locked) => withRefresh(() => api.patch(`/bot/bonushunts/${id}/lock`, { locked: locked ? 0 : 1 }));
  const deleteHunt = async (id) => {
    if (!window.confirm('Bonushunt loeschen?')) return;
    await withRefresh(() => api.delete(`/bot/bonushunts/${id}`));
  };

  const createSlot = async (e) => {
    e.preventDefault();
    await withRefresh(async () => {
      await api.post('/bot/slots', slotForm);
      setSlotForm(emptySlot);
    });
  };

  const updateCurrentPlaying = async () => withRefresh(() => api.put('/bot/current-playing', { slot_id: selectedSlotId ? Number(selectedSlotId) : null }));

  const createOffer = async (e) => {
    e.preventDefault();
    await withRefresh(async () => {
      await api.post('/bot/offers', offerForm);
      setOfferForm(emptyOffer);
    });
  };

  const updateOffer = async (offerId, patch) => {
    const offer = offers.find((o) => o.id === offerId);
    if (!offer) return;
    await withRefresh(() => api.put(`/bot/offers/${offerId}`, { ...offer, ...patch }));
  };

  const toggleOfferLock = async (offerId, locked) => withRefresh(() => api.patch(`/bot/offers/${offerId}/lock`, { locked: locked ? 0 : 1 }));
  const deleteOffer = async (offerId) => {
    if (!window.confirm('Offer loeschen?')) return;
    await withRefresh(() => api.delete(`/bot/offers/${offerId}`));
  };

  const startSession = async () => withRefresh(() => api.post('/bot/sessions/start', { start_balance: sessionStartBalance === '' ? null : Number(sessionStartBalance) }));
  const endSession = async () => withRefresh(() => api.post('/bot/sessions/end', { end_balance: sessionEndBalance === '' ? null : Number(sessionEndBalance) }));
  const finalizeSession = async (sessionId) => withRefresh(() => api.post(`/bot/sessions/${sessionId}/finalize`, {}));

  const createBet = async (e) => {
    e.preventDefault();
    await withRefresh(async () => {
      await api.post('/bot/bets', {
        ...betForm,
        amount: Number(betForm.amount) || 0,
        win_amount: Number(betForm.win_amount) || 0,
        slot_name: betForm.slot_name || undefined,
        provider: betForm.provider || undefined,
        slot_id: betSlotId ? Number(betSlotId) : undefined
      });
      setBetForm(emptyBet);
      setBetSlotId('');
    });
  };

  const updateBet = async (betId, patch) => {
    const bet = bets.find((b) => b.id === betId);
    if (!bet) return;
    await withRefresh(() => api.patch(`/bot/bets/${betId}`, { ...bet, ...patch }));
  };

  const deleteBet = async (betId) => {
    if (!window.confirm('Bet loeschen?')) return;
    await withRefresh(() => api.delete(`/bot/bets/${betId}`));
  };

  const refreshStats = async () => {
    const params = {};
    if (statsFilter.from) params.from = statsFilter.from;
    if (statsFilter.to) params.to = statsFilter.to;
    if (statsFilter.session_id) params.session_id = statsFilter.session_id;
    if (statsFilter.slot_id) params.slot_id = statsFilter.slot_id;
    try {
      const res = await api.get('/bot/stats/performance', { params });
      setStats(res.data || { slotPerformance: [], bonushuntPerformance: {}, sessionPerformance: [] });
    } catch (err) {
      alert(err.response?.data?.error || 'Stats konnten nicht geladen werden');
    }
  };

  const rotateOverlayToken = async () => withRefresh(() => api.post('/bot/overlay-links/rotate'));
  const revokeOverlayToken = async () => withRefresh(() => api.post('/bot/overlay-links/revoke'));
  const updateOverlaySettings = async (patch) => withRefresh(() => api.put('/bot/overlay-settings', { ...overlay.settings, ...patch }));

  const updateOverlayEditor = (patch) => {
    setOverlayConfigs((prev) => ({
      ...prev,
      [overlayEditorType]: mergeOverlayEditorConfig(
        { ...prev[overlayEditorType], ...patch },
        defaultOverlayEditorConfig()
      )
    }));
  };

  const saveOverlayEditor = async () => {
    await withRefresh(() => api.put(`/bot/overlay-config/${overlayEditorType}`, overlayConfigs[overlayEditorType]));
  };

  const resetOverlayEditor = async () => {
    await withRefresh(() => api.post(`/bot/overlay-config/${overlayEditorType}/reset`));
  };

  const rotateIngestToken = async () => withRefresh(() => api.post('/bot/ingest-token/rotate'));
  const revokeIngestToken = async () => withRefresh(() => api.post('/bot/ingest-token/revoke'));

  const updateRule = async (eventType, patch) => {
    const next = { ...rules, [eventType]: { ...(rules[eventType] || {}), ...patch } };
    await withRefresh(() => api.put('/bot/rules', next));
  };

  const approveModQueue = async (id) => withRefresh(() => api.post(`/bot/mod-queue/${id}/approve`));
  const rejectModQueue = async (id) => withRefresh(() => api.post(`/bot/mod-queue/${id}/reject`));

  if (loading) return <div className="p-8 text-gray-400">Laedt...</div>;

  return (
    <div className="p-8 space-y-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Bot</h1>
          <p className="text-gray-400 text-sm mt-1">Rolle: <span className="text-white font-bold">{permissions.role}</span> | Moderation: <span className="text-white font-bold">{canModerate ? 'aktiv' : 'gesperrt'}</span> | Mod-Queue: <span className="text-white font-bold">{modQueueCount}</span></p>
          {error && <p className="text-red-400 text-sm mt-2">{error}</p>}
        </div>
        <button
          onClick={() => setIsHelpOpen(true)}
          className="bg-white/10 hover:bg-white/20 text-white px-3 py-2 rounded-lg text-sm font-medium inline-flex items-center gap-2 border border-white/10"
          aria-label="Hilfe öffnen"
        >
          <CircleHelp size={16} />
          Hilfe
        </button>
      </div>

      <section className="bg-[#16181D] border border-white/5 p-6 rounded-2xl space-y-4">
        <h2 className="text-lg font-bold text-white">Event Ingestion</h2>
        <p className="text-xs text-gray-400">Endpoint: <code>/api/bot/events/ingest</code> | Header: <code>x-bot-token</code> | Replay-Schutz via nonce + timestamp, Rate Limit aktiv.</p>
        <div className="flex flex-wrap gap-2 items-center">
          <code className="text-xs bg-[#1F2229] px-2 py-1 rounded text-gray-200 break-all">{ingest.token || 'Token widerrufen'}</code>
          <button onClick={rotateIngestToken} className="text-xs bg-blue-600 hover:bg-blue-700 text-white px-2 py-1 rounded inline-flex items-center gap-1"><RefreshCw size={12} /> Token reset</button>
          <button onClick={revokeIngestToken} className="text-xs bg-rose-600 hover:bg-rose-700 text-white px-2 py-1 rounded inline-flex items-center gap-1"><Ban size={12} /> Token revoke</button>
          {ingest.token && <button onClick={() => copy(ingest.token)} className="text-xs bg-white/10 text-white px-2 py-1 rounded inline-flex items-center gap-1"><Copy size={12} /> Copy</button>}
        </div>
      </section>

      <section className="bg-[#16181D] border border-white/5 p-6 rounded-2xl space-y-4">
        <h2 className="text-lg font-bold text-white">Rule Engine</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {eventTypeOrder.map((evt) => {
            const rule = rules[evt] || { enabled: true, action_mode: 'auto' };
            return (
              <div key={evt} className="bg-[#1F2229] border border-white/5 rounded-lg p-3 flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm text-white font-bold">{evt}</p>
                  <p className="text-xs text-gray-500">{rule.enabled ? 'enabled' : 'disabled'} / {rule.action_mode}</p>
                </div>
                <div className="flex gap-2">
                  <label className="text-xs text-gray-300 inline-flex items-center gap-1">
                    <input type="checkbox" checked={!!rule.enabled} onChange={(e) => updateRule(evt, { enabled: e.target.checked })} /> enable
                  </label>
                  <select value={rule.action_mode} onChange={(e) => updateRule(evt, { action_mode: e.target.value })} className="bg-[#16181D] border border-white/10 rounded px-1 py-1 text-xs text-white">
                    <option value="auto">auto</option>
                    <option value="queue">queue</option>
                    <option value="off">off</option>
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="bg-[#16181D] border border-white/5 p-6 rounded-2xl space-y-4">
        <h2 className="text-lg font-bold text-white">Session-Management</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="bg-[#1F2229] border border-white/5 rounded-xl p-3">
            <p className="text-xs text-gray-500 uppercase font-bold">Aktive Session</p>
            <p className="text-white font-bold mt-1">{activeSession ? `#${activeSession.id}` : 'Keine aktiv'}</p>
            <p className="text-xs text-gray-400 mt-1">Start: {activeSession?.start_time || '-'} | Wager: {activeSession?.total_wager ?? 0} | P/L: {activeSession?.total_profit_loss ?? 0}</p>
            {canManageSessions && (
              <div className="mt-3 space-y-2">
                <input type="number" step="0.01" value={sessionStartBalance} onChange={(e) => setSessionStartBalance(e.target.value)} placeholder="Start-Balance" className="w-full bg-[#16181D] border border-white/10 rounded px-2 py-1 text-xs text-white" />
                <button onClick={startSession} className="w-full text-xs bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-1 rounded">Session starten</button>
              </div>
            )}
          </div>
          <div className="bg-[#1F2229] border border-white/5 rounded-xl p-3">
            <p className="text-xs text-gray-500 uppercase font-bold">Session beenden</p>
            <input type="number" step="0.01" value={sessionEndBalance} onChange={(e) => setSessionEndBalance(e.target.value)} placeholder="End-Balance" className="w-full mt-2 bg-[#16181D] border border-white/10 rounded px-2 py-1 text-xs text-white" />
            <button disabled={!canManageSessions || !activeSession} onClick={endSession} className="w-full mt-2 text-xs bg-rose-600 hover:bg-rose-700 text-white px-2 py-1 rounded disabled:opacity-50">Session beenden</button>
          </div>
          <div className="bg-[#1F2229] border border-white/5 rounded-xl p-3 max-h-48 overflow-auto">
            <p className="text-xs text-gray-500 uppercase font-bold mb-2">Letzte Sessions</p>
            <div className="space-y-2">
              {sessions.slice(0, 10).map((s) => (
                <div key={s.id} className="text-xs text-gray-300 border border-white/5 rounded px-2 py-1">
                  <div className="flex justify-between"><span>#{s.id}</span><span>{s.end_time ? 'closed' : 'live'}</span></div>
                  <div>Wager {s.total_wager ?? 0} | P/L {s.total_profit_loss ?? 0}</div>
                  {canManageSessions && !s.finalized && <button onClick={() => finalizeSession(s.id)} className="mt-1 text-[11px] bg-white/10 text-white px-2 py-1 rounded">Final bestaetigen</button>}
                </div>
              ))}
              {sessions.length === 0 && <p className="text-gray-500 text-xs">Keine Sessions vorhanden.</p>}
            </div>
          </div>
        </div>
      </section>

      <section className="bg-[#16181D] border border-white/5 p-6 rounded-2xl space-y-4">
        <h2 className="text-lg font-bold text-white">Wager / Bet Tracking</h2>
        {canModerate && (
          <form onSubmit={createBet} className="grid grid-cols-1 md:grid-cols-6 gap-3">
            <input type="number" step="0.01" className="bg-[#1F2229] border border-white/5 rounded-lg px-3 py-2 text-white" placeholder="Einsatz" value={betForm.amount} onChange={(e) => setBetForm({ ...betForm, amount: e.target.value })} required />
            <input type="number" step="0.01" className="bg-[#1F2229] border border-white/5 rounded-lg px-3 py-2 text-white" placeholder="Gewinn" value={betForm.win_amount} onChange={(e) => setBetForm({ ...betForm, win_amount: e.target.value })} />
            <input className="bg-[#1F2229] border border-white/5 rounded-lg px-3 py-2 text-white" placeholder="Slot Name" value={betForm.slot_name} onChange={(e) => setBetForm({ ...betForm, slot_name: e.target.value })} />
            <input className="bg-[#1F2229] border border-white/5 rounded-lg px-3 py-2 text-white" placeholder="Provider" value={betForm.provider} onChange={(e) => setBetForm({ ...betForm, provider: e.target.value })} />
            <select className="bg-[#1F2229] border border-white/5 rounded-lg px-3 py-2 text-white" value={betSlotId} onChange={(e) => setBetSlotId(e.target.value)}>
              <option value="">Slot optional</option>
              {slots.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <button className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-3 py-2 font-bold text-sm">Bet speichern</button>
          </form>
        )}
        <div className="space-y-2 max-h-56 overflow-auto">
          {bets.map((b) => (
            <div key={b.id} className="bg-[#1F2229] border border-white/5 rounded-xl p-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-sm text-white font-bold">{b.slot_name || 'Unbekannt'} <span className="text-gray-400 font-normal">{b.provider || ''}</span></p>
                <p className="text-xs text-gray-400">Einsatz {b.amount} | Gewinn {b.win_amount} | Session #{b.session_id} | {b.created_at}</p>
              </div>
              {canModerate && <div className="flex items-center gap-2"><button onClick={() => updateBet(b.id, { win_amount: Number(b.win_amount || 0) + 1 })} className="text-xs px-2 py-1 rounded bg-white/10 text-white">Win +1</button><button onClick={() => deleteBet(b.id)} className="p-2 text-gray-300 hover:text-red-400"><Trash2 size={14} /></button></div>}
            </div>
          ))}
          {bets.length === 0 && <p className="text-sm text-gray-500">Keine Bets vorhanden.</p>}
        </div>
      </section>

      <section className="bg-[#16181D] border border-white/5 p-6 rounded-2xl space-y-4">
        <h2 className="text-lg font-bold text-white">Statistiken</h2>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
          <input type="datetime-local" value={statsFilter.from} onChange={(e) => setStatsFilter({ ...statsFilter, from: e.target.value })} className="bg-[#1F2229] border border-white/5 rounded px-2 py-2 text-xs text-white" />
          <input type="datetime-local" value={statsFilter.to} onChange={(e) => setStatsFilter({ ...statsFilter, to: e.target.value })} className="bg-[#1F2229] border border-white/5 rounded px-2 py-2 text-xs text-white" />
          <select value={statsFilter.session_id} onChange={(e) => setStatsFilter({ ...statsFilter, session_id: e.target.value })} className="bg-[#1F2229] border border-white/5 rounded px-2 py-2 text-xs text-white">
            <option value="">Alle Sessions</option>
            {sessions.map((s) => <option key={s.id} value={s.id}>Session #{s.id}</option>)}
          </select>
          <select value={statsFilter.slot_id} onChange={(e) => setStatsFilter({ ...statsFilter, slot_id: e.target.value })} className="bg-[#1F2229] border border-white/5 rounded px-2 py-2 text-xs text-white">
            <option value="">Alle Slots</option>
            {slots.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button onClick={refreshStats} className="bg-white/10 hover:bg-white/20 text-white rounded px-2 py-2 text-xs">Filter anwenden</button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="bg-[#1F2229] border border-white/5 rounded-xl p-3 max-h-56 overflow-auto">
            <p className="text-xs text-gray-500 uppercase font-bold mb-2">Slot Performance</p>
            <div className="space-y-2">
              {(stats.slotPerformance || []).map((s, idx) => (
                <div key={`${s.slot_name}-${idx}`} className="text-xs text-gray-300 border border-white/5 rounded px-2 py-1">
                  <div className="font-bold text-white">{s.slot_name}</div>
                  <div>Wager {s.total_wager} | Win {s.total_win}</div>
                  <div>P/L {s.profit_loss} | ROI {s.roi}%</div>
                </div>
              ))}
              {(!stats.slotPerformance || stats.slotPerformance.length === 0) && <p className="text-xs text-gray-500">Keine Slot-Daten.</p>}
            </div>
          </div>
          <div className="bg-[#1F2229] border border-white/5 rounded-xl p-3">
            <p className="text-xs text-gray-500 uppercase font-bold mb-2">Bonushunt Performance</p>
            <div className="text-xs text-gray-300 space-y-1">
              <div>Avg Bonus Cost: {stats.bonushuntPerformance?.avg_bonus_cost ?? 0}</div>
              <div>Avg Win: {stats.bonushuntPerformance?.avg_win ?? 0}</div>
              <div>Avg Multiplier: {stats.bonushuntPerformance?.avg_multiplier ?? 0}</div>
              <div>ROI: {stats.bonushuntPerformance?.roi ?? 0}%</div>
            </div>
          </div>
          <div className="bg-[#1F2229] border border-white/5 rounded-xl p-3 max-h-56 overflow-auto">
            <p className="text-xs text-gray-500 uppercase font-bold mb-2">Session Performance</p>
            <div className="space-y-2">
              {(stats.sessionPerformance || []).map((s) => (
                <div key={s.id} className="text-xs text-gray-300 border border-white/5 rounded px-2 py-1">
                  <div className="font-bold text-white">Session #{s.id}</div>
                  <div>Dauer {s.duration_minutes} min | Wager/min {s.wager_per_minute}</div>
                  <div>Profit/min {s.profit_per_minute} | P/L {s.total_profit_loss}</div>
                </div>
              ))}
              {(!stats.sessionPerformance || stats.sessionPerformance.length === 0) && <p className="text-xs text-gray-500">Keine Session-Daten.</p>}
            </div>
          </div>
        </div>
      </section>

      <section className="bg-[#16181D] border border-white/5 p-6 rounded-2xl space-y-4">
        <h2 className="text-lg font-bold text-white">Overlay Links</h2>
        <p className="text-xs text-gray-500">OBS Empfehlung: 1920x1080, 60 FPS, Browser Source hardware acceleration an.</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {overlayTypeOrder.map((k) => (
            <div key={k} className="bg-[#1F2229] border border-white/5 rounded-xl p-3">
              <p className="text-sm text-white font-bold mb-2">/{k}</p>
              <div className="text-xs text-gray-400 break-all mb-2">{overlayLinks[k] || 'Token widerrufen'}</div>
              <button disabled={!overlayLinks[k]} onClick={() => copy(overlayLinks[k])} className="text-xs bg-white/10 text-white px-2 py-1 rounded inline-flex items-center gap-1 disabled:opacity-50"><Copy size={12} /> Copy</button>
            </div>
          ))}

          <div className="bg-[#1F2229] border border-white/5 rounded-xl p-3 space-y-2">
            <p className="text-sm text-white font-bold">Overlay Optionen</p>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <select value={overlay.settings.overlay_scale} onChange={(e) => updateOverlaySettings({ overlay_scale: e.target.value })} className="bg-[#16181D] border border-white/10 rounded px-2 py-1 text-white"><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select>
              <select value={overlay.settings.overlay_background_mode} onChange={(e) => updateOverlaySettings({ overlay_background_mode: e.target.value })} className="bg-[#16181D] border border-white/10 rounded px-2 py-1 text-white"><option value="transparent">transparent</option><option value="semi">semi</option><option value="solid">solid</option></select>
              <select value={overlay.settings.overlay_layout} onChange={(e) => updateOverlaySettings({ overlay_layout: e.target.value })} className="bg-[#16181D] border border-white/10 rounded px-2 py-1 text-white"><option value="normal">normal</option><option value="compact">compact</option></select>
              <input value={overlay.settings.overlay_font_family || 'inherit'} onChange={(e) => updateOverlaySettings({ overlay_font_family: e.target.value })} className="bg-[#16181D] border border-white/10 rounded px-2 py-1 text-white" placeholder="Font family" />
            </div>
            <div className="flex gap-2">
              <button onClick={rotateOverlayToken} className="text-xs bg-blue-600 hover:bg-blue-700 text-white px-2 py-1 rounded inline-flex items-center gap-1"><RefreshCw size={12} /> Token reset</button>
              <button onClick={revokeOverlayToken} className="text-xs bg-rose-600 hover:bg-rose-700 text-white px-2 py-1 rounded inline-flex items-center gap-1"><Ban size={12} /> Token revoke</button>
            </div>
          </div>
        </div>

        <div className="bg-[#1F2229] border border-white/5 rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">Overlay Editor (Live)</h3>
            <select value={overlayEditorType} onChange={(e) => setOverlayEditorType(e.target.value)} className="bg-[#16181D] border border-white/10 rounded px-2 py-1 text-white text-sm">
              {overlayTypeOrder.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 text-sm">
                <select value={selectedOverlayConfig.preset} onChange={(e) => updateOverlayEditor({ preset: e.target.value })} className="bg-[#16181D] border border-white/10 rounded px-2 py-1 text-white">
                  <option value="minimal">minimal</option>
                  <option value="clean">clean</option>
                  <option value="neon">neon</option>
                  <option value="dark">dark</option>
                </select>
                <select value={selectedOverlayConfig.variant} onChange={(e) => updateOverlayEditor({ variant: e.target.value })} className="bg-[#16181D] border border-white/10 rounded px-2 py-1 text-white">
                  <option value="compact">compact</option>
                  <option value="normal">normal</option>
                  <option value="large">large</option>
                </select>
                <select value={selectedOverlayConfig.alignment} onChange={(e) => updateOverlayEditor({ alignment: e.target.value })} className="bg-[#16181D] border border-white/10 rounded px-2 py-1 text-white">
                  <option value="left">left</option>
                  <option value="center">center</option>
                  <option value="right">right</option>
                </select>
                <div className="flex items-center gap-2 text-xs text-gray-300 bg-[#16181D] border border-white/10 rounded px-2">
                  <span>Scale</span>
                  <input type="range" min="0.75" max="1.5" step="0.05" value={selectedOverlayConfig.scale} onChange={(e) => updateOverlayEditor({ scale: Number(e.target.value) })} className="w-full" />
                  <span>{Number(selectedOverlayConfig.scale).toFixed(2)}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="bg-[#16181D] border border-white/10 rounded px-2 py-2 text-gray-300 flex items-center gap-2">Primary<input type="color" value={selectedOverlayConfig.colors.primary} onChange={(e) => updateOverlayEditor({ colors: { ...selectedOverlayConfig.colors, primary: e.target.value } })} className="ml-auto bg-transparent border-0 p-0 h-6 w-8" /></label>
                <label className="bg-[#16181D] border border-white/10 rounded px-2 py-2 text-gray-300 flex items-center gap-2">Accent<input type="color" value={selectedOverlayConfig.colors.accent} onChange={(e) => updateOverlayEditor({ colors: { ...selectedOverlayConfig.colors, accent: e.target.value } })} className="ml-auto bg-transparent border-0 p-0 h-6 w-8" /></label>
                <label className="bg-[#16181D] border border-white/10 rounded px-2 py-2 text-gray-300 flex items-center gap-2">Text<input type="color" value={selectedOverlayConfig.colors.text} onChange={(e) => updateOverlayEditor({ colors: { ...selectedOverlayConfig.colors, text: e.target.value } })} className="ml-auto bg-transparent border-0 p-0 h-6 w-8" /></label>
                <label className="bg-[#16181D] border border-white/10 rounded px-2 py-2 text-gray-300 flex items-center gap-2">Background<input type="color" value={selectedOverlayConfig.colors.background} onChange={(e) => updateOverlayEditor({ colors: { ...selectedOverlayConfig.colors, background: e.target.value } })} className="ml-auto bg-transparent border-0 p-0 h-6 w-8" /></label>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="bg-[#16181D] border border-white/10 rounded px-2 py-2 text-gray-300 inline-flex items-center gap-2"><input type="checkbox" checked={!!selectedOverlayConfig.background.enabled} onChange={(e) => updateOverlayEditor({ background: { ...selectedOverlayConfig.background, enabled: e.target.checked } })} /> Background</label>
                <label className="bg-[#16181D] border border-white/10 rounded px-2 py-2 text-gray-300 inline-flex items-center gap-2">Opacity <input type="range" min="0" max="1" step="0.05" value={selectedOverlayConfig.background.opacity} onChange={(e) => updateOverlayEditor({ background: { ...selectedOverlayConfig.background, opacity: Number(e.target.value) } })} className="w-full" /></label>
                <label className="bg-[#16181D] border border-white/10 rounded px-2 py-2 text-gray-300 inline-flex items-center gap-2"><input type="checkbox" checked={!!selectedOverlayConfig.toggles.showProvider} onChange={(e) => updateOverlayEditor({ toggles: { ...selectedOverlayConfig.toggles, showProvider: e.target.checked } })} /> showProvider</label>
                <label className="bg-[#16181D] border border-white/10 rounded px-2 py-2 text-gray-300 inline-flex items-center gap-2"><input type="checkbox" checked={!!selectedOverlayConfig.toggles.showRtp} onChange={(e) => updateOverlayEditor({ toggles: { ...selectedOverlayConfig.toggles, showRtp: e.target.checked } })} /> showRtp</label>
                <label className="bg-[#16181D] border border-white/10 rounded px-2 py-2 text-gray-300 inline-flex items-center gap-2"><input type="checkbox" checked={!!selectedOverlayConfig.toggles.showVolatility} onChange={(e) => updateOverlayEditor({ toggles: { ...selectedOverlayConfig.toggles, showVolatility: e.target.checked } })} /> showVolatility</label>
                <label className="bg-[#16181D] border border-white/10 rounded px-2 py-2 text-gray-300 inline-flex items-center gap-2"><input type="checkbox" checked={!!selectedOverlayConfig.toggles.showMaxWin} onChange={(e) => updateOverlayEditor({ toggles: { ...selectedOverlayConfig.toggles, showMaxWin: e.target.checked } })} /> showMaxWin</label>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="bg-[#16181D] border border-white/10 rounded px-2 py-2 text-gray-300 flex items-center gap-2">Font Size
                  <input type="number" min="10" max="36" value={selectedOverlayConfig.typography.fontSize} onChange={(e) => updateOverlayEditor({ typography: { ...selectedOverlayConfig.typography, fontSize: Number(e.target.value) || 13 } })} className="ml-auto w-16 bg-black/30 border border-white/10 rounded px-1 py-1 text-white" />
                </label>
                <label className="bg-[#16181D] border border-white/10 rounded px-2 py-2 text-gray-300 flex items-center gap-2">Font Weight
                  <input type="number" min="300" max="900" step="100" value={selectedOverlayConfig.typography.fontWeight} onChange={(e) => updateOverlayEditor({ typography: { ...selectedOverlayConfig.typography, fontWeight: Number(e.target.value) || 700 } })} className="ml-auto w-16 bg-black/30 border border-white/10 rounded px-1 py-1 text-white" />
                </label>
              </div>

              <div className="flex gap-2">
                <button onClick={saveOverlayEditor} disabled={!canModerate} className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 rounded inline-flex items-center gap-1 disabled:opacity-50"><Save size={12} /> Speichern</button>
                <button onClick={resetOverlayEditor} disabled={!canModerate} className="text-xs bg-white/10 text-white px-3 py-2 rounded inline-flex items-center gap-1 disabled:opacity-50"><RefreshCw size={12} /> Zuruecksetzen</button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs text-gray-400">Live-Preview (echtes Overlay Rendering, gleiche URL wie OBS)</p>
              {overlayLinks[overlayEditorType] ? (
                <iframe title={`preview-${overlayEditorType}`} src={overlayLinks[overlayEditorType]} className="w-full h-64 rounded border border-white/10 bg-black/20" />
              ) : (
                <div className="w-full h-64 rounded border border-white/10 bg-black/20 flex items-center justify-center text-sm text-gray-500">Token widerrufen - keine Vorschau verfuegbar</div>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="bg-[#16181D] border border-white/5 p-6 rounded-2xl space-y-4">
        <h2 className="text-lg font-bold text-white">Moderator Queue</h2>
        <div className="space-y-2">
          {modQueue.map((q) => (
            <div key={q.id} className="bg-[#1F2229] border border-white/5 rounded-lg p-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-white">{q.event_type}</p>
                <p className="text-xs text-gray-500">Reason: {q.reason || '-'} | Created: {q.created_at}</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => approveModQueue(q.id)} className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-1 rounded inline-flex items-center gap-1"><Check size={12} /> Approve</button>
                <button onClick={() => rejectModQueue(q.id)} className="text-xs bg-rose-600 hover:bg-rose-700 text-white px-2 py-1 rounded inline-flex items-center gap-1"><X size={12} /> Reject</button>
              </div>
            </div>
          ))}
          {modQueue.length === 0 && <p className="text-sm text-gray-500">Keine offenen Events in der Mod-Queue.</p>}
        </div>
      </section>

      <section className="bg-[#16181D] border border-white/5 p-6 rounded-2xl space-y-4">
        <h2 className="text-lg font-bold text-white">Bonushunt-Management</h2>
        {canModerate && (
          <form onSubmit={createHunt} className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <input className="bg-[#1F2229] border border-white/5 rounded-lg px-3 py-2 text-white" placeholder="Titel" value={huntForm.title} onChange={(e) => setHuntForm({ ...huntForm, title: e.target.value })} required />
            <select className="bg-[#1F2229] border border-white/5 rounded-lg px-3 py-2 text-white" value={huntForm.status} onChange={(e) => setHuntForm({ ...huntForm, status: e.target.value })}><option value="open">open</option><option value="active">active</option><option value="completed">completed</option></select>
            <input type="number" step="0.01" className="bg-[#1F2229] border border-white/5 rounded-lg px-3 py-2 text-white" placeholder="Buy-in" value={huntForm.buy_in} onChange={(e) => setHuntForm({ ...huntForm, buy_in: e.target.value })} />
            <input className="bg-[#1F2229] border border-white/5 rounded-lg px-3 py-2 text-white" placeholder="Notiz" value={huntForm.notes} onChange={(e) => setHuntForm({ ...huntForm, notes: e.target.value })} />
            <button className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-3 py-2 font-bold text-sm flex items-center justify-center gap-2"><Plus size={14} /> Hinzufuegen</button>
          </form>
        )}

        <div className="space-y-2">
          {hunts.map((h) => (
            <div key={h.id} className="bg-[#1F2229] border border-white/5 rounded-xl p-3 flex items-center justify-between gap-3">
              <div><p className="text-white font-bold text-sm">{h.title}</p><p className="text-xs text-gray-400">Status: {h.status} | Buy-in: {h.buy_in} | {h.notes || 'ohne Notiz'}</p></div>
              {canModerate && <div className="flex items-center gap-2"><select className="bg-[#16181D] border border-white/10 rounded px-2 py-1 text-xs text-white" value={h.status} onChange={(e) => updateHuntStatus(h.id, e.target.value)}><option value="open">open</option><option value="active">active</option><option value="completed">completed</option></select><button onClick={() => toggleHuntLock(h.id, h.locked)} className="p-2 text-gray-300 hover:text-white">{h.locked ? <Lock size={14} /> : <Unlock size={14} />}</button><button onClick={() => deleteHunt(h.id)} className="p-2 text-gray-300 hover:text-red-400"><Trash2 size={14} /></button></div>}
            </div>
          ))}
          {hunts.length === 0 && <p className="text-sm text-gray-500">Keine Bonushunts vorhanden.</p>}
        </div>
      </section>

      <section className="bg-[#16181D] border border-white/5 p-6 rounded-2xl space-y-4">
        <h2 className="text-lg font-bold text-white">Currently Playing / Slot-Daten</h2>
        {canModerate && (
          <form onSubmit={createSlot} className="grid grid-cols-1 md:grid-cols-6 gap-3">
            <input className="bg-[#1F2229] border border-white/5 rounded-lg px-3 py-2 text-white" placeholder="Slot" value={slotForm.name} onChange={(e) => setSlotForm({ ...slotForm, name: e.target.value })} required />
            <input className="bg-[#1F2229] border border-white/5 rounded-lg px-3 py-2 text-white" placeholder="Provider" value={slotForm.provider} onChange={(e) => setSlotForm({ ...slotForm, provider: e.target.value })} />
            <input type="number" step="0.01" className="bg-[#1F2229] border border-white/5 rounded-lg px-3 py-2 text-white" placeholder="RTP" value={slotForm.rtp} onChange={(e) => setSlotForm({ ...slotForm, rtp: e.target.value })} />
            <input className="bg-[#1F2229] border border-white/5 rounded-lg px-3 py-2 text-white" placeholder="Volatilitaet" value={slotForm.volatility} onChange={(e) => setSlotForm({ ...slotForm, volatility: e.target.value })} />
            <input className="bg-[#1F2229] border border-white/5 rounded-lg px-3 py-2 text-white" placeholder="Max-Win" value={slotForm.max_win} onChange={(e) => setSlotForm({ ...slotForm, max_win: e.target.value })} />
            <button className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-3 py-2 font-bold text-sm">Slot speichern</button>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[#1F2229] border border-white/5 rounded-xl p-4">
            <p className="text-xs text-gray-500 uppercase font-bold">Aktuell gespielt</p>
            <p className="text-white font-bold mt-1">{currentPlaying?.name || 'Kein Slot gesetzt'}</p>
            <p className="text-xs text-gray-400 mt-1">RTP: {currentPlaying?.rtp ?? '-'} | Volatilitaet: {currentPlaying?.volatility || '-'} | Max-Win: {currentPlaying?.max_win || '-'}</p>
            {canModerate && <div className="mt-3 flex gap-2"><select className="flex-1 bg-[#16181D] border border-white/10 rounded px-2 py-2 text-sm text-white" value={selectedSlotId} onChange={(e) => setSelectedSlotId(e.target.value)}><option value="">Kein Slot</option>{slots.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select><button onClick={updateCurrentPlaying} className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 rounded text-sm font-bold flex items-center gap-1"><Save size={14} /> Setzen</button></div>}
          </div>
          <div className="bg-[#1F2229] border border-white/5 rounded-xl p-4 max-h-56 overflow-auto"><p className="text-xs text-gray-500 uppercase font-bold mb-2">Verfuegbare Slots</p><div className="space-y-2">{slots.map((s) => <div key={s.id} className="text-sm text-gray-200 border border-white/5 rounded px-2 py-1">{s.name} ({s.provider || 'n/a'}) | RTP {s.rtp ?? '-'} | {s.volatility || '-'} | {s.max_win || '-'}</div>)}{slots.length === 0 && <p className="text-sm text-gray-500">Keine Slots vorhanden.</p>}</div></div>
        </div>
      </section>

      <section className="bg-[#16181D] border border-white/5 p-6 rounded-2xl space-y-4">
        <h2 className="text-lg font-bold text-white">Casino Offers</h2>
        {canModerate && <form onSubmit={createOffer} className="grid grid-cols-1 md:grid-cols-5 gap-3"><input className="bg-[#1F2229] border border-white/5 rounded-lg px-3 py-2 text-white" placeholder="Titel" value={offerForm.title} onChange={(e) => setOfferForm({ ...offerForm, title: e.target.value })} required /><input className="bg-[#1F2229] border border-white/5 rounded-lg px-3 py-2 text-white" placeholder="Beschreibung" value={offerForm.description} onChange={(e) => setOfferForm({ ...offerForm, description: e.target.value })} /><input className="bg-[#1F2229] border border-white/5 rounded-lg px-3 py-2 text-white" placeholder="Link" value={offerForm.link} onChange={(e) => setOfferForm({ ...offerForm, link: e.target.value })} /><input type="number" className="bg-[#1F2229] border border-white/5 rounded-lg px-3 py-2 text-white" placeholder="Prioritaet" value={offerForm.priority} onChange={(e) => setOfferForm({ ...offerForm, priority: e.target.value })} /><button className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-3 py-2 font-bold text-sm">Offer speichern</button></form>}
        <div className="space-y-2">{offers.map((o) => <div key={o.id} className="bg-[#1F2229] border border-white/5 rounded-xl p-3 flex items-center justify-between gap-3"><div><p className="text-white font-bold text-sm">{o.title}</p><p className="text-xs text-gray-400">Prio {o.priority} | {o.is_active ? 'aktiv' : 'inaktiv'} | Klicks {o.clicks || 0} | Unique {o.unique_clicks || 0} | Letzte Aktivitaet {o.last_activity || '-'}</p></div>{canModerate && <div className="flex items-center gap-2"><button onClick={() => updateOffer(o.id, { is_active: o.is_active ? 0 : 1 })} className="text-xs px-2 py-1 rounded bg-white/10 text-white">{o.is_active ? 'Deaktivieren' : 'Aktivieren'}</button><button onClick={() => updateOffer(o.id, { priority: Math.max(1, Number(o.priority) - 1) })} className="text-xs px-2 py-1 rounded bg-white/10 text-white">Prio +</button><button onClick={() => toggleOfferLock(o.id, o.locked)} className="p-2 text-gray-300 hover:text-white">{o.locked ? <Lock size={14} /> : <Unlock size={14} />}</button><button onClick={() => deleteOffer(o.id)} className="p-2 text-gray-300 hover:text-red-400"><Trash2 size={14} /></button></div>}</div>)}{offers.length === 0 && <p className="text-sm text-gray-500">Keine Offers vorhanden.</p>}</div>
      </section>

      <section className="bg-[#16181D] border border-white/5 p-6 rounded-2xl space-y-3">
        <h2 className="text-lg font-bold text-white">Audit Log</h2>
        <div className="max-h-72 overflow-auto space-y-2">
          {audit.map((row) => (
            <div key={row.id} className="bg-[#1F2229] border border-white/5 rounded-lg p-2 text-xs text-gray-300">
              <div className="flex justify-between"><span className="font-bold text-white">{row.action} {row.entity}</span><span>{row.timestamp}</span></div>
              <div className="text-gray-400">Role: {row.actor_role || '-'} | IP: {row.source_ip || '-'} | Entity-ID: {row.entity_id ?? '-'}</div>
            </div>
          ))}
          {audit.length === 0 && <p className="text-sm text-gray-500">Noch keine Logs.</p>}
        </div>
      </section>

      <section className="bg-[#16181D] border border-white/5 p-6 rounded-2xl space-y-3">
        <h2 className="text-lg font-bold text-white">Browser-Extension Spezifikation</h2>
        <p className="text-sm text-gray-300">Primäre Signale: URL-Matches + DOM-Selektoren pro Provider. Fallback: manuelle Confirm-Buttons im Overlay senden identische Events an /api/bot/events/ingest.</p>
        <ul className="text-xs text-gray-400 space-y-1">
          <li>URL Patterns: /game/, /slot/, /bonus-buy/, /feature-spin/</li>
          <li>DOM Selectors: [data-slot-name], .game-title, .rtp-value, .volatility-badge, .maxwin</li>
          <li>Provider Patterns: pragmatic, hacksaw, nolimit, netent (hostname + DOM fingerprint)</li>
          <li>Unsicherheits-Fallback: confidence &lt; 0.7 ⇒ Confirm Slot Name UI in Extension und Event mit uncertain=true</li>
        </ul>
        <details className="text-xs text-gray-400">
          <summary className="cursor-pointer text-gray-300">Event Schema Beispiele</summary>
          <pre className="mt-2 bg-[#1F2229] border border-white/5 rounded p-2 overflow-auto">{JSON.stringify(eventSchema, null, 2)}</pre>
        </details>
      </section>

      <BotHelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
    </div>
  );
};

export default Bot;
