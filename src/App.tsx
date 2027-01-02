import { useState } from 'react';
import { Download } from 'lucide-react';
import { TabDeskView } from './components/TabDeskView';

export default function App() {
  const [tabdeskDownloadTrigger, setTabdeskDownloadTrigger] = useState(0);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
          >
            TabDesk
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]">
            <a
              href="#tabdesk-workbench"
              className="hover:text-[#0F172A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Workbench
            </a>
            <a
              href="#tabdesk-install"
              className="hover:text-[#0F172A] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Install Guide
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setTabdeskDownloadTrigger((n) => n + 1)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download TabDesk
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        <TabDeskView onDownloadTrigger={tabdeskDownloadTrigger} />
      </main>

      <footer className="border-t border-[#E2E8F0] bg-white py-8">
        <div className="max-w-[1200px] mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
          <div className="font-medium text-[#0F172A]">TabDesk</div>
          <div>
            Manifest V3 tab &amp; workspace manager · Streaming AI Triage via server-side Gemini proxy
          </div>
          <button
            type="button"
            onClick={() => setTabdeskDownloadTrigger((n) => n + 1)}
            className="hover:text-[#0F172A] transition-colors cursor-pointer"
          >
            Download .zip
          </button>
        </div>
      </footer>
    </div>
  );
}
