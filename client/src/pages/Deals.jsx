import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Plus, Trash2, Edit2, CheckCircle2, PauseCircle, Share2 } from 'lucide-react';

const PLATFORMS = [
  { id: 'twitter', name: 'Twitter / X' },
  { id: 'tiktok', name: 'TikTok' },
  { id: 'instagram', name: 'Instagram' },
  { id: 'twitch', name: 'Twitch' },
  { id: 'telegram', name: 'Telegram' }
];

const Deals = () => {
  const { api } = useAuth();
  const [deals, setDeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [formData, setFormData] = useState({
    link: '',
    code: '',
    description: '',
    image: '',
    platforms: []
  });

  const fetchDeals = async () => {
    try {
      const res = await api.get('/deals');
      setDeals(res.data);
    } catch (error) {
      console.error('Failed to fetch deals', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeals();
  }, [api]);

  const togglePlatform = (platformId) => {
    setFormData(prev => ({
      ...prev,
      platforms: prev.platforms.includes(platformId)
        ? prev.platforms.filter(p => p !== platformId)
        : [...prev.platforms, platformId]
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/deals', formData);
      setFormData({ link: '', code: '', description: '', image: '', platforms: [] });
      setIsAdding(false);
      fetchDeals();
    } catch (error) {
      alert('Fehler beim Hinzufügen');
    }
  };

  const toggleStatus = async (deal) => {
    try {
      await api.put(`/deals/${deal.id}`, {
        ...deal,
        status: deal.status === 'active' ? 'paused' : 'active'
      });
      fetchDeals();
    } catch (error) {
      alert('Fehler beim Ändern des Status');
    }
  };

  const deleteDeal = async (id) => {
    if (!window.confirm('Möchtest du diesen Deal wirklich löschen?')) return;
    try {
      await api.delete(`/deals/${id}`);
      fetchDeals();
    } catch (error) {
      alert('Fehler beim Löschen');
    }
  };

  if (loading) return <div className="p-8 text-gray-400">Lädt...</div>;

  return (
    <div className="p-8 space-y-8">
      <div className="flex justify-between items-end">
        <div>
          <h1 className="text-2xl font-bold text-white">Deal-Verwaltung</h1>
          <p className="text-gray-400 text-sm mt-1">Erstelle Deals und wähle Plattformen für die automatische Streuung.</p>
        </div>
        <button 
          onClick={() => setIsAdding(!isAdding)}
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-2 transition-all shadow-lg shadow-blue-600/20"
        >
          {isAdding ? 'Abbrechen' : <><Plus size={18} /> Deal hinzufügen</>}
        </button>
      </div>

      {isAdding && (
        <div className="bg-[#16181D] border border-white/5 p-6 rounded-2xl">
          <h2 className="text-lg font-bold text-white mb-6">Neuen Deal hinzufügen</h2>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-1">Casino-Link</label>
                  <input 
                    type="url" 
                    value={formData.link}
                    onChange={(e) => setFormData({...formData, link: e.target.value})}
                    placeholder="https://casino.com/register?aff=123"
                    className="w-full bg-[#1F2229] border border-white/5 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500 transition-colors"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-1">Dealcode</label>
                  <input 
                    type="text" 
                    value={formData.code}
                    onChange={(e) => setFormData({...formData, code: e.target.value})}
                    placeholder="DEALFORGE"
                    className="w-full bg-[#1F2229] border border-white/5 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500 transition-colors"
                    required
                  />
                </div>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-1">Bonus-Beschreibung</label>
                  <input 
                    type="text" 
                    value={formData.description}
                    onChange={(e) => setFormData({...formData, description: e.target.value})}
                    placeholder="100% Bonus auf die erste Einzahlung"
                    className="w-full bg-[#1F2229] border border-white/5 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500 transition-colors"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-1">Bild-URL (optional)</label>
                  <input 
                    type="text" 
                    value={formData.image}
                    onChange={(e) => setFormData({...formData, image: e.target.value})}
                    placeholder="https://example.com/image.png"
                    className="w-full bg-[#1F2229] border border-white/5 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500 transition-colors"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-400 mb-3">Plattformen für automatische Streuung</label>
              <div className="flex flex-wrap gap-3">
                {PLATFORMS.map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePlatform(p.id)}
                    className={`px-4 py-2 rounded-lg text-sm font-bold border transition-all ${
                      formData.platforms.includes(p.id)
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-[#1F2229] border-white/5 text-gray-400 hover:border-white/20'
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-white/5">
              <button type="submit" className="bg-white text-black font-bold px-8 py-3 rounded-xl hover:bg-gray-100 transition-all shadow-lg">
                Deal & Streuung aktivieren
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="bg-[#16181D] border border-white/5 rounded-2xl overflow-hidden shadow-xl">
        <table className="w-full text-left">
          <thead className="bg-[#1F2229] text-gray-400 text-xs font-bold uppercase tracking-wider">
            <tr>
              <th className="px-6 py-4">Status</th>
              <th className="px-6 py-4">Deal / Beschreibung</th>
              <th className="px-6 py-4">Plattformen</th>
              <th className="px-6 py-4">Code</th>
              <th className="px-6 py-4 text-right">Aktionen</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {deals.length > 0 ? deals.map((deal) => (
              <tr key={deal.id} className="text-sm hover:bg-white/5 transition-colors group">
                <td className="px-6 py-4 whitespace-nowrap">
                  <button 
                    onClick={() => toggleStatus(deal)}
                    className={`flex items-center gap-1.5 font-bold uppercase text-[10px] px-2 py-0.5 rounded-md ${
                      deal.status === 'active' 
                        ? 'bg-emerald-500/10 text-emerald-500' 
                        : 'bg-red-500/10 text-red-500'
                    }`}
                  >
                    {deal.status === 'active' ? (
                      <><CheckCircle2 size={10} /> Aktiv</>
                    ) : (
                      <><PauseCircle size={10} /> Pausiert</>
                    )}
                  </button>
                </td>
                <td className="px-6 py-4">
                  <div>
                    <p className="text-white font-bold">{deal.description}</p>
                    <p className="text-gray-500 text-xs truncate max-w-xs mt-0.5">{deal.link}</p>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex gap-1">
                    {deal.platforms.map(p => (
                      <span key={p} className="text-[10px] bg-white/5 px-1.5 py-0.5 rounded text-gray-400 uppercase font-bold">
                        {p}
                      </span>
                    ))}
                    {deal.platforms.length === 0 && <span className="text-gray-600 text-xs">—</span>}
                  </div>
                </td>
                <td className="px-6 py-4">
                  <code className="bg-[#1F2229] text-blue-500 px-2 py-1 rounded font-mono font-bold">{deal.code}</code>
                </td>
                <td className="px-6 py-4 text-right space-x-2">
                  <button className="p-2 text-gray-400 hover:text-white transition-colors"><Edit2 size={16} /></button>
                  <button 
                    onClick={() => deleteDeal(deal.id)}
                    className="p-2 text-gray-400 hover:text-red-500 transition-colors"
                  >
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            )) : (
              <tr>
                <td colSpan="5" className="px-6 py-12 text-center text-gray-500">
                  <p className="text-sm">Noch keine Deals vorhanden.</p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Deals;
