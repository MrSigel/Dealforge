import React, { useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { 
  CheckCircle2, 
  Clock, 
  Layout, 
  Share2, 
  Zap, 
  ShieldCheck, 
  BarChart3, 
  MessageSquare
} from 'lucide-react';

import { AuthProvider, useAuth } from './context/AuthContext';
import AuthModal from './components/AuthModal';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import Deals from './pages/Deals';
import WebsiteConfig from './pages/WebsiteConfig';
import PublicPage from './pages/PublicPage';
import Settings from './pages/Settings';
import Bot from './pages/Bot';

// --- Landing Page Components ---
const BackgroundEffects = () => {
  const shouldReduceMotion = useReducedMotion();
  return (
    <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none bg-[#0B0C10]">
      <motion.div 
        animate={shouldReduceMotion ? {} : { opacity: [0.1, 0.2, 0.1] }}
        transition={{ duration: 10, repeat: Infinity }}
        className="absolute top-[-5%] left-[-5%] w-[400px] h-[400px] bg-blue-500/10 rounded-full blur-[80px]"
      />
    </div>
  );
};

const Navbar = ({ onOpenAuth }) => {
  const { user } = useAuth();
  return (
    <nav className="fixed top-0 w-full z-50 bg-[#16181D]/90 backdrop-blur-md border-b border-white/5">
      <div className="max-w-5xl mx-auto px-6 flex justify-between items-center h-14">
        <Link to="/" className="text-lg font-bold text-white tracking-tight">
          DEAL<span className="text-blue-500">FORGE</span>
        </Link>
        <div className="hidden md:flex space-x-6 text-sm">
          {['Problem', 'Lösung', 'Funktion', 'Features'].map((item) => (
            <a key={item} href={`/#${item.toLowerCase()}`} className="text-gray-400 hover:text-white transition-colors">{item}</a>
          ))}
        </div>
        {user ? (
          <Link to="/dashboard" className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 rounded-md text-sm font-semibold transition-all">
            Dashboard
          </Link>
        ) : (
          <button 
            onClick={onOpenAuth}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 rounded-md text-sm font-semibold transition-all"
          >
            Login / Register
          </button>
        )}
      </div>
    </nav>
  );
};

const Hero = ({ onOpenAuth }) => (
  <section className="pt-28 pb-12 lg:pt-36 lg:pb-20">
    <div className="max-w-3xl mx-auto px-6 text-center">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
        <h1 className="text-3xl lg:text-5xl font-bold text-white mb-4 leading-tight tracking-tight">
          Ein Deal. Alle Plattformen. <br/><span className="text-blue-500">Kein Aufwand.</span>
        </h1>
        <p className="text-base text-gray-400 mb-8 max-w-xl mx-auto leading-relaxed">
          Deals einmal hochladen und automatisch über Social Media verbreiten.
        </p>
        <div className="flex flex-col sm:flex-row justify-center gap-3">
          <button 
            onClick={onOpenAuth}
            className="bg-white text-black px-6 py-2.5 rounded-lg font-bold text-sm hover:bg-gray-100 transition-all shadow-lg"
          >
            Jetzt starten
          </button>
          <button className="bg-white/5 text-white px-6 py-2.5 rounded-lg font-bold text-sm border border-white/10 hover:bg-white/10 transition-all">
            So funktioniert's
          </button>
        </div>
      </motion.div>
    </div>
  </section>
);

const SectionWrapper = ({ children, id, className = "" }) => (
  <section id={id} className={`py-12 lg:py-16 ${className}`}>
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-50px" }}
      transition={{ duration: 0.5 }}
      className="max-w-5xl mx-auto px-6"
    >
      {children}
    </motion.div>
  </section>
);

const ProblemSolution = () => (
  <SectionWrapper id="problem" className="bg-[#16181D]">
    <div className="grid lg:grid-cols-2 gap-10 items-center">
      <div className="space-y-6">
        <h2 className="text-2xl font-bold text-white tracking-tight">Das Problem</h2>
        <div className="space-y-3 text-sm">
          {[
            { text: "Manuelle Bewerbung kostet Zeit", icon: Clock },
            { text: "Effizienzverlust durch Copy-Paste", icon: Layout },
            { text: "Hohe Fehlerquote bei Plattform-Regeln", icon: ShieldCheck },
            { text: "Verlust von Reichweite & Vertrauen", icon: BarChart3 }
          ].map((item, idx) => (
            <div key={idx} className="flex items-center gap-3">
              <div className="bg-red-500/10 p-1.5 rounded-md text-red-500"><item.icon size={16} /></div>
              <p className="text-gray-400">{item.text}</p>
            </div>
          ))}
        </div>
      </div>
      <div id="loesung" className="bg-[#1F2229] border border-white/5 p-6 rounded-2xl shadow-xl">
        <h2 className="text-xl font-bold text-white mb-4">Die Lösung</h2>
        <div className="space-y-3 text-sm">
          {["Deal einmal hochladen", "Plattformen auswählen", "Vorlage wählen", "Automatische Verteilung"].map((text, idx) => (
            <div key={idx} className="flex items-center gap-3">
              <CheckCircle2 size={16} className="text-blue-500" />
              <p className="text-gray-300 font-medium">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  </SectionWrapper>
);

const HowItWorks = () => (
  <SectionWrapper id="funktion" className="bg-[#0B0C10]">
    <div className="text-center mb-10">
      <h2 className="text-2xl font-bold text-white mb-2">So funktioniert es</h2>
      <p className="text-gray-400 text-sm">In wenigen Schritten zur Automatisierung.</p>
    </div>
    <div className="grid md:grid-cols-4 gap-4">
      {[
        { s: "01", t: "Upload", d: "Deal hochladen." },
        { s: "02", t: "Auswahl", d: "Plattformen wählen." },
        { s: "03", t: "Template", d: "Vorlagen wählen." },
        { s: "04", t: "Verteilung", d: "Auto-Versand." }
      ].map((item, idx) => (
        <div key={idx} className="p-5 bg-[#16181D] border border-white/5 rounded-xl">
          <span className="text-blue-500 font-mono text-[10px] font-bold block mb-2">{item.s}</span>
          <h3 className="text-base font-bold text-white mb-1">{item.t}</h3>
          <p className="text-xs text-gray-400 leading-relaxed">{item.d}</p>
        </div>
      ))}
    </div>
  </SectionWrapper>
);

const Features = () => (
  <SectionWrapper id="features" className="bg-[#16181D]">
    <div className="grid md:grid-cols-3 gap-4">
      {[
        { t: "Smart Distribution", d: "Intelligente Verteilung.", icon: Share2 },
        { t: "Native Templates", d: "Optimierte Vorlagen.", icon: Layout },
        { t: "Compliance-First", d: "Rechtlich sicher.", icon: ShieldCheck },
        { t: "Real-time Tracking", d: "Tracking in Echtzeit.", icon: BarChart3 },
        { t: "Performance Hub", d: "Zentrale Übersicht.", icon: Zap },
        { t: "AI Assistant", d: "Kein Copywriting.", icon: MessageSquare }
      ].map((feature, idx) => (
        <div key={idx} className="p-6 bg-[#1F2229] border border-white/5 rounded-xl transition-all hover:border-blue-500/20">
          <feature.icon size={24} className="text-blue-500 mb-4" />
          <h3 className="text-base font-bold text-white mb-2">{feature.t}</h3>
          <p className="text-xs text-gray-400">{feature.d}</p>
        </div>
      ))}
    </div>
  </SectionWrapper>
);

const Footer = () => (
  <footer className="py-8 bg-[#0B0C10] border-t border-white/5">
    <div className="max-w-5xl mx-auto px-6 flex justify-between items-center text-gray-500 text-[10px] font-medium">
      <div className="text-sm font-bold text-white tracking-tight">
        DEAL<span className="text-blue-500">FORGE</span>
      </div>
      <p>© {new Date().getFullYear()} Dealforge</p>
    </div>
  </footer>
);

const LandingPage = ({ onOpenAuth }) => (
  <div className="min-h-screen bg-[#0B0C10] text-gray-200 selection:bg-blue-500/30 font-sans antialiased overflow-x-hidden">
    <BackgroundEffects />
    <Navbar onOpenAuth={onOpenAuth} />
    <main>
      <Hero onOpenAuth={onOpenAuth} />
      <ProblemSolution />
      <HowItWorks />
      <Features />
    </main>
    <Footer />
  </div>
);

// --- Layout Wrapper ---
const DashboardLayout = ({ children }) => {
  const { user, loading } = useAuth();
  
  if (loading) return null;
  if (!user) return <Navigate to="/" />;

  return (
    <div className="flex min-h-screen bg-[#0B0C10] text-gray-200 font-sans antialiased">
      <Sidebar />
      <main className="flex-1 overflow-y-auto">
        {children}
      </main>
    </div>
  );
};

function AppContent() {
  const [isAuthOpen, setIsAuthOpen] = useState(false);

  return (
    <>
      <Routes>
        <Route path="/" element={<LandingPage onOpenAuth={() => setIsAuthOpen(true)} />} />
        <Route path="/dashboard" element={<DashboardLayout><Dashboard /></DashboardLayout>} />
        <Route path="/dashboard/deals" element={<DashboardLayout><Deals /></DashboardLayout>} />
        <Route path="/dashboard/website" element={<DashboardLayout><WebsiteConfig /></DashboardLayout>} />
        <Route path="/dashboard/bot" element={<DashboardLayout><Bot /></DashboardLayout>} />
        <Route path="/dashboard/settings" element={<DashboardLayout><Settings /></DashboardLayout>} />
        <Route path="/w/:userId" element={<PublicPage />} />
      </Routes>
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
    </>
  );
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <AppContent />
      </Router>
    </AuthProvider>
  );
}

export default App;
