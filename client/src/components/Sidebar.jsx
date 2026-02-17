import React from 'react';
import { NavLink } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Tag, 
  Globe, 
  Cpu,
  Settings, 
  LogOut 
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const Sidebar = () => {
  const { logout, user } = useAuth();

  const navItems = [
    { icon: LayoutDashboard, label: 'Startseite', path: '/dashboard' },
    { icon: Tag, label: 'Deals', path: '/dashboard/deals' },
    { icon: Globe, label: 'Website', path: '/dashboard/website' },
    { icon: Cpu, label: 'Bot', path: '/dashboard/bot' },
    { icon: Settings, label: 'Einstellungen', path: '/dashboard/settings' },
  ];

  return (
    <div className="w-64 bg-[#16181D] border-r border-white/5 flex flex-col h-screen sticky top-0">
      <div className="p-6">
        <div className="text-xl font-bold text-white tracking-tight">
          DEAL<span className="text-blue-500">FORGE</span>
        </div>
      </div>

      <nav className="flex-1 px-4 space-y-2">
        {navItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/dashboard'}
            className={({ isActive }) => `
              flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all
              ${isActive 
                ? 'bg-blue-600/10 text-blue-500' 
                : 'text-gray-400 hover:bg-white/5 hover:text-white'}
            `}
          >
            <item.icon size={18} />
            {item.label}
          </NavLink>
        ))}
      </nav>

      <div className="p-4 border-t border-white/5">
        <div className="px-4 py-3 mb-4">
          <p className="text-xs text-gray-500 font-medium mb-1">Eingeloggt als</p>
          <p className="text-sm text-white font-bold truncate">{user?.name}</p>
        </div>
        <button 
          onClick={logout}
          className="flex items-center gap-3 w-full px-4 py-3 text-sm font-medium text-gray-400 hover:text-red-500 hover:bg-red-500/5 rounded-lg transition-all"
        >
          <LogOut size={18} />
          Abmelden
        </button>
      </div>
    </div>
  );
};

export default Sidebar;
