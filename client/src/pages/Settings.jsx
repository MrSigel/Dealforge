import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { User, Shield, Bell, Twitch, Save } from 'lucide-react';

const Settings = () => {
  const { user, api } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [saving, setSaving] = useState(false);

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      // For now we just mock the update or implement a simple route
      // await api.put('/auth/profile', { name });
      alert('Profil aktualisiert (Funktion vorbereitet)');
    } catch (error) {
      alert('Fehler beim Aktualisieren');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-8 space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-white">Einstellungen</h1>
        <p className="text-gray-400 text-sm mt-1">Verwalte deinen Account und deine Präferenzen.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-[#16181D] border border-white/5 p-6 rounded-2xl">
            <div className="flex items-center gap-2 mb-6">
              <User className="text-blue-500" size={20} />
              <h2 className="text-lg font-bold text-white">Profil-Informationen</h2>
            </div>
            <form onSubmit={handleUpdateProfile} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-1">Name</label>
                  <input 
                    type="text" 
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-[#1F2229] border border-white/5 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500 transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-1">E-Mail-Adresse</label>
                  <input 
                    type="email" 
                    value={email}
                    disabled
                    className="w-full bg-[#1F2229] border border-white/5 rounded-lg px-4 py-2 text-gray-500 cursor-not-allowed"
                  />
                </div>
              </div>
              <button 
                type="submit" 
                disabled={saving}
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-2 transition-all disabled:opacity-50"
              >
                <Save size={18} /> {saving ? 'Speichert...' : 'Profil speichern'}
              </button>
            </form>
          </div>

          <div className="bg-[#16181D] border border-white/5 p-6 rounded-2xl">
            <div className="flex items-center gap-2 mb-6">
              <Shield className="text-blue-500" size={20} />
              <h2 className="text-lg font-bold text-white">Sicherheit</h2>
            </div>
            <div className="space-y-4">
              <button className="text-white text-sm font-medium hover:text-blue-500 transition-colors">Passwort ändern</button>
              <div className="pt-4 border-t border-white/5">
                <button className="text-red-500 text-sm font-medium hover:text-red-400 transition-colors">Account löschen</button>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-[#16181D] border border-white/5 p-6 rounded-2xl">
            <div className="flex items-center gap-2 mb-6">
              <Twitch className="text-[#9146FF]" size={20} />
              <h2 className="text-lg font-bold text-white">Verbindungen</h2>
            </div>
            <p className="text-gray-400 text-sm mb-6">Verbinde deinen Twitch-Kanal, um Deals automatisch zu synchronisieren.</p>
            <button className="w-full bg-[#9146FF] hover:bg-[#7D38DB] text-white font-bold py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2">
              <Twitch size={18} /> Mit Twitch verbinden
            </button>
          </div>

          <div className="bg-[#16181D] border border-white/5 p-6 rounded-2xl">
            <div className="flex items-center gap-2 mb-6">
              <Bell className="text-blue-500" size={20} />
              <h2 className="text-lg font-bold text-white">Benachrichtigungen</h2>
            </div>
            <div className="space-y-3">
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox" defaultChecked className="rounded border-white/5 bg-[#1F2229] text-blue-500 focus:ring-blue-500" />
                <span className="text-sm text-gray-400">E-Mail bei neuen Deals</span>
              </label>
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox" defaultChecked className="rounded border-white/5 bg-[#1F2229] text-blue-500 focus:ring-blue-500" />
                <span className="text-sm text-gray-400">Monatliche Performance-Berichte</span>
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Settings;
