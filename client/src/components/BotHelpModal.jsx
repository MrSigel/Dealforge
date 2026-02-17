import React, { useEffect, useMemo, useRef, useState } from 'react';

const helpSections = [
  {
    id: 'ueberblick',
    title: 'Abschnitt 1: Überblick',
    items: [
      'Dashboard = Steuerzentrale',
      'Bot = reagiert auf Ereignisse und führt Regeln aus',
      'Overlays = Anzeige im Stream',
      'Mods = greifen nur ein, wenn etwas unklar ist'
    ]
  },
  {
    id: 'bot-aktivieren',
    title: 'Abschnitt 2: Bot aktivieren (Pflicht)',
    items: [
      '1. Bot-Seite öffnen',
      '2. „Bot aktiv“ einschalten',
      '3. Modus wählen: „Automatisch (empfohlen)“ oder „Halb-automatisch“',
      '4. Speichern'
    ]
  },
  {
    id: 'obs',
    title: 'Abschnitt 3: Overlays in OBS einfügen',
    items: [
      'Dashboard → Overlays → Links kopieren:',
      'Bonushunt Overlay',
      'Currently Playing Overlay',
      'Offers Overlay',
      'OBS: Quelle hinzufügen → Browser → URL einfügen',
      'Empfohlene Einstellungen: Breite 1920, Höhe 1080, FPS 60'
    ]
  },
  {
    id: 'bonushunt',
    title: 'Abschnitt 4: Bonushunt Automatik',
    items: [
      'Automatik aktualisiert Status & Overlays live',
      'Wenn etwas nicht sicher erkannt wird: landet in der Mod-Queue',
      'Optional: Bonus manuell als „gekauft/geöffnet/abgeschlossen“ markieren'
    ]
  },
  {
    id: 'nowplaying',
    title: 'Abschnitt 5: Currently Playing',
    items: [
      'Slotwechsel wird automatisch erkannt',
      'Wenn unklar: kurze Bestätigungsabfrage, ein Klick genügt'
    ]
  },
  {
    id: 'offers',
    title: 'Abschnitt 6: Offers',
    items: [
      'Offers aktivieren/deaktivieren, Priorität setzen',
      'Bot blendet aktive Offers automatisch ein und trackt Klicks'
    ]
  },
  {
    id: 'design',
    title: 'Abschnitt 7: Design & Layout',
    items: [
      'Overlays übernehmen Theme automatisch',
      'Optionen: Größe, Hintergrund (transparent/dunkel), Layout (kompakt/normal)',
      'Änderungen wirken sofort'
    ]
  },
  {
    id: 'mods',
    title: 'Abschnitt 8: Mods & Sicherheit',
    items: [
      'Mods können korrigieren und Events freigeben',
      'Alles wird im Audit-Log protokolliert (Wer/Was/Wann)'
    ]
  },
  {
    id: 'fehler',
    title: 'Abschnitt 9: Häufige Fehler',
    items: [
      'Overlay leer: Bot aktiv? richtiger Link?',
      'Slot falsch: bestätigen/korrigieren',
      'Bonus fehlt: manuell hinzufügen, Bot übernimmt danach'
    ]
  }
];

const BotHelpModal = ({ isOpen, onClose }) => {
  const [expanded, setExpanded] = useState(() => new Set(['ueberblick']));
  const closeButtonRef = useRef(null);
  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);

  const allSectionIds = useMemo(() => helpSections.map((section) => section.id), []);

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current = document.activeElement;
    closeButtonRef.current?.focus();

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== 'Tab') return;
      const container = dialogRef.current;
      if (!container) return;

      const focusable = Array.from(
        container.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
      ).filter((element) => !element.hasAttribute('disabled'));

      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (previousFocusRef.current && previousFocusRef.current.focus) {
        previousFocusRef.current.focus();
      }
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleSection = (id) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => {
    setExpanded(new Set(allSectionIds));
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      aria-hidden={false}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Bot & Overlays – Einrichtung"
        className="w-full max-w-4xl bg-[#16181D] border border-white/10 rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="px-6 py-5 border-b border-white/10">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-white">Bot & Overlays – Einrichtung</h2>
              <p className="text-sm text-gray-400 mt-1">
                Diese Hilfe führt dich Schritt für Schritt durch Bot-Automation, Overlays und Moderationsabläufe.
                Alles ist so aufgebaut, dass du jederzeit manuell eingreifen kannst.
              </p>
            </div>
            <button
              ref={closeButtonRef}
              onClick={onClose}
              className="text-sm bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-lg font-medium"
              aria-label="Hilfe schließen"
            >
              Schließen
            </button>
          </div>
        </div>

        <div className="px-6 py-4 border-b border-white/10">
          <div className="flex flex-wrap gap-2">
            {helpSections.map((section) => (
              <button
                key={section.id}
                onClick={() => {
                  setExpanded((current) => {
                    const next = new Set(current);
                    next.add(section.id);
                    return next;
                  });
                  const el = document.getElementById(`help-${section.id}`);
                  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="text-xs bg-[#1F2229] border border-white/10 hover:border-blue-500/40 text-gray-200 px-2 py-1 rounded-md"
              >
                {section.title.replace('Abschnitt ', '')}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-[55vh] overflow-y-auto px-6 py-4 space-y-3">
          {helpSections.map((section) => {
            const isExpanded = expanded.has(section.id);
            return (
              <section
                key={section.id}
                id={`help-${section.id}`}
                className="bg-[#1F2229] border border-white/5 rounded-xl"
              >
                <button
                  onClick={() => toggleSection(section.id)}
                  className="w-full text-left px-4 py-3 text-white font-semibold flex items-center justify-between"
                  aria-expanded={isExpanded}
                  aria-controls={`help-content-${section.id}`}
                >
                  <span>{section.title}</span>
                  <span className="text-gray-400 text-xs">{isExpanded ? 'Zuklappen' : 'Aufklappen'}</span>
                </button>

                {isExpanded && (
                  <div id={`help-content-${section.id}`} className="px-4 pb-4 text-sm text-gray-300 space-y-2">
                    {section.items.map((line, idx) => (
                      <p key={`${section.id}-${idx}`}>{line}</p>
                    ))}
                  </div>
                )}
              </section>
            );
          })}

          <p className="text-xs text-gray-500 pt-2">
            Dieses System nutzt keine Casino-APIs. Die Automatik basiert auf Browser-/Systemereignissen und bleibt jederzeit kontrollierbar.
          </p>
        </div>

        <div className="px-6 py-4 border-t border-white/10 flex items-center justify-end gap-2">
          <button
            onClick={expandAll}
            className="bg-white/10 hover:bg-white/20 text-white px-3 py-2 rounded-lg text-sm font-medium"
          >
            Alles aufklappen
          </button>
          <button
            onClick={onClose}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-bold"
          >
            Schließen
          </button>
        </div>
      </div>
    </div>
  );
};

export default BotHelpModal;
