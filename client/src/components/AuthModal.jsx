import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const AuthModal = ({ isOpen, onClose }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const { login, register } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (isLogin) {
        await login(email, password);
      } else {
        await register(name, email, password);
      }
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'Etwas ist schiefgelaufen');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-[#16181D] border border-white/10 rounded-3xl w-full max-w-[440px] relative shadow-2xl overflow-hidden"
      >
        <button 
          onClick={onClose} 
          className="absolute top-6 right-6 z-20 text-gray-400 hover:text-white transition-colors p-2 hover:bg-white/5 rounded-full"
        >
          <X size={20} />
        </button>

        <div className="relative p-10 pt-12">
          {/* Progress Header */}
          <div className="mb-10">
            <h2 className="text-3xl font-black text-white tracking-tight mb-2">
              {isLogin ? 'Willkommen zurück' : 'Account erstellen'}
            </h2>
            <p className="text-gray-400 text-sm">
              {isLogin 
                ? 'Melde dich an, um deine Deals zu verwalten.' 
                : 'Starte jetzt mit deiner eigenen Deal-Plattform.'}
            </p>
          </div>

          {/* Sliding Container */}
          <div className="relative overflow-hidden">
            <motion.div
              animate={{ x: isLogin ? 0 : -440 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="flex w-[880px]"
            >
              {/* Login Panel */}
              <div className="w-[440px] pr-20">
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-gray-500 ml-1">E-Mail</label>
                    <input 
                      type="email" 
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-[#1F2229] border border-white/5 rounded-2xl px-5 py-4 text-white focus:outline-none focus:border-blue-500/50 transition-all placeholder:text-gray-600"
                      placeholder="name@example.com"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-gray-500 ml-1">Passwort</label>
                    <input 
                      type="password" 
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-[#1F2229] border border-white/5 rounded-2xl px-5 py-4 text-white focus:outline-none focus:border-blue-500/50 transition-all placeholder:text-gray-600"
                      placeholder="••••••••"
                      required
                    />
                  </div>

                  {isLogin && error && <p className="text-red-500 text-xs font-bold bg-red-500/10 p-3 rounded-xl">{error}</p>}

                  <button type="submit" className="w-full bg-blue-600 hover:bg-blue-500 text-white font-black py-4 rounded-2xl transition-all shadow-lg shadow-blue-600/20 active:scale-[0.98] mt-4">
                    Einloggen
                  </button>
                </form>
              </div>

              {/* Register Panel */}
              <div className="w-[440px] pr-20">
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-gray-500 ml-1">Name</label>
                    <input 
                      type="text" 
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full bg-[#1F2229] border border-white/5 rounded-2xl px-5 py-4 text-white focus:outline-none focus:border-blue-500/50 transition-all placeholder:text-gray-600"
                      placeholder="Dein Name"
                      required={!isLogin}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-gray-500 ml-1">E-Mail</label>
                    <input 
                      type="email" 
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-[#1F2229] border border-white/5 rounded-2xl px-5 py-4 text-white focus:outline-none focus:border-blue-500/50 transition-all placeholder:text-gray-600"
                      placeholder="name@example.com"
                      required={!isLogin}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-gray-500 ml-1">Passwort</label>
                    <input 
                      type="password" 
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-[#1F2229] border border-white/5 rounded-2xl px-5 py-4 text-white focus:outline-none focus:border-blue-500/50 transition-all placeholder:text-gray-600"
                      placeholder="••••••••"
                      required={!isLogin}
                    />
                  </div>

                  {!isLogin && error && <p className="text-red-500 text-xs font-bold bg-red-500/10 p-3 rounded-xl">{error}</p>}

                  <button type="submit" className="w-full bg-blue-600 hover:bg-blue-500 text-white font-black py-4 rounded-2xl transition-all shadow-lg shadow-blue-600/20 active:scale-[0.98] mt-4">
                    Account erstellen
                  </button>
                </form>
              </div>
            </motion.div>
          </div>

          <div className="mt-10 pt-8 border-t border-white/5 text-center">
            <p className="text-sm text-gray-500 font-medium">
              {isLogin ? 'Noch keinen Account?' : 'Bereits einen Account?'}
              <button 
                onClick={() => {
                  setIsLogin(!isLogin);
                  setError('');
                }}
                className="text-blue-500 hover:text-blue-400 font-black ml-2 transition-colors"
              >
                {isLogin ? 'Jetzt registrieren' : 'Hier einloggen'}
              </button>
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default AuthModal;
