import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  MousePointerClick, 
  Tag, 
  TrendingUp, 
  Activity 
} from 'lucide-react';

const StatCard = ({ title, value, icon: Icon, color }) => (
  <div className="bg-[#16181D] border border-white/5 p-6 rounded-2xl">
    <div className="flex justify-between items-start mb-4">
      <div className={`p-2 rounded-lg ${color}`}>
        <Icon size={20} />
      </div>
    </div>
    <h3 className="text-gray-400 text-sm font-medium">{title}</h3>
    <p className="text-2xl font-bold text-white mt-1">{value}</p>
  </div>
);

const Dashboard = () => {
  const { api } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await api.get('/stats/overview');
        setStats(res.data);
      } catch (error) {
        console.error('Failed to fetch stats', error);
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, [api]);

  if (loading) return <div className="p-8 text-gray-400">Lädt...</div>;

  return (
    <div className="p-8 space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-white">Dashboard Übersicht</h1>
        <p className="text-gray-400 text-sm mt-1">Willkommen zurück! Hier ist der Status deiner Deals.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard 
          title="Aktive Deals" 
          value={stats?.activeDeals || 0} 
          icon={Tag} 
          color="bg-blue-500/10 text-blue-500" 
        />
        <StatCard 
          title="Gesamt-Klicks" 
          value={stats?.totalClicks || 0} 
          icon={MousePointerClick} 
          color="bg-purple-500/10 text-purple-500" 
        />
        <StatCard 
          title="Offer-Klicks" 
          value={stats?.offerClicks || 0} 
          icon={TrendingUp} 
          color="bg-emerald-500/10 text-emerald-500" 
        />
        <StatCard 
          title="Plattformen" 
          value={stats?.platformClicks?.length || 0} 
          icon={Activity} 
          color="bg-orange-500/10 text-orange-500" 
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-[#16181D] border border-white/5 rounded-2xl p-6">
          <h2 className="text-lg font-bold text-white mb-6">Plattform-Verteilung</h2>
          {stats?.platformClicks?.length > 0 ? (
            <div className="space-y-4">
              {stats.platformClicks.map((p) => (
                <div key={p.platform} className="flex items-center justify-between">
                  <span className="text-gray-400 text-sm uppercase">{p.platform}</span>
                  <div className="flex-1 mx-4 h-2 bg-white/5 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-blue-500" 
                      style={{ width: `${(p.count / stats.totalClicks) * 100}%` }}
                    />
                  </div>
                  <span className="text-white font-bold text-sm">{p.count}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500 text-sm">Keine Plattform-Daten vorhanden.</p>
          )}
        </div>

        <div className="bg-[#16181D] border border-white/5 rounded-2xl p-6">
          <h2 className="text-lg font-bold text-white mb-6">Letzte Aktivitäten</h2>
          {stats?.recentActivity?.length > 0 ? (
            <div className="space-y-4">
              {stats.recentActivity.map((activity, idx) => (
                <div key={idx} className="flex items-center gap-4">
                  <div className="w-2 h-2 rounded-full bg-blue-500" />
                  <div className="flex-1">
                    <p className="text-sm text-white font-medium">{activity.title}</p>
                    <p className="text-xs text-gray-500">{new Date(activity.timestamp).toLocaleDateString()}</p>
                  </div>
                  <span className="text-[10px] font-bold text-blue-500 uppercase px-2 py-0.5 bg-blue-500/10 rounded">Deal veröffentlicht</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500 text-sm">Noch keine Aktivitäten vorhanden.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
