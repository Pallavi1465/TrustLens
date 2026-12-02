import { useEffect, useState } from 'react';
import { getHealth } from './api.js';
import Sidebar from './components/Sidebar.jsx';
import StatusBar from './components/StatusBar.jsx';
import UrlAnalyzer from './components/UrlAnalyzer.jsx';
import PolicyAnalyzer from './components/PolicyAnalyzer.jsx';
import AiAssistant from './components/AiAssistant.jsx';
import HistoryPanel from './components/HistoryPanel.jsx';
import Overview from './components/Overview.jsx';
import SystemStatus from './components/SystemStatus.jsx';

// The Chrome extension opens the dashboard as http://localhost:5173/?site=<url>
// ("?url" is avoided because Vite reserves it for asset imports)
const params = new URLSearchParams(window.location.search);
const urlFromExtension = params.get('site') || '';

export default function App() {
  const [view, setView] = useState(urlFromExtension ? 'scan' : 'overview');
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState(false);
  const [urlResult, setUrlResult] = useState(null);
  const [policyResult, setPolicyResult] = useState(null);
  const [policyPrefill, setPolicyPrefill] = useState('');
  const [initialUrl, setInitialUrl] = useState(urlFromExtension);
  const [messages, setMessages] = useState([]);
  const [contextType, setContextType] = useState('none');
  const [historyKey, setHistoryKey] = useState(0);

  useEffect(() => {
    getHealth()
      .then((h) => { setHealth(h); setHealthError(false); })
      .catch(() => setHealthError(true));
  }, []);

  function handleUrlResult(r) {
    setUrlResult(r);
    setContextType('url');
    setHistoryKey((k) => k + 1);
  }

  function handlePolicyResult(r) {
    setPolicyResult(r);
    setContextType('policy');
    setHistoryKey((k) => k + 1);
  }

  return (
    <div className="layout">
      <Sidebar view={view} onChange={setView} />
      <main className="main">
        <div className="topbar">
          <div className="topbar-title">AI-Powered Web Privacy & Intelligence Assistant</div>
          <StatusBar health={health} error={healthError} />
        </div>

        {healthError && (
          <div className="alert alert-error">
            Cannot reach the TrustLens backend. Start it with <code>cd backend && npm run dev</code> and refresh this page.
          </div>
        )}

        {view === 'overview' && (
          <Overview
            health={health}
            healthError={healthError}
            refreshKey={historyKey}
            onQuickScan={(u) => { setInitialUrl(u); setView('scan'); }}
            onOpenUrl={(u) => { setInitialUrl(u); setView('scan'); }}
            onNavigate={setView}
          />
        )}
        {view === 'scan' && (
          <UrlAnalyzer
            key={initialUrl}
            result={urlResult}
            onResult={handleUrlResult}
            initialUrl={initialUrl}
            onAskAi={() => { setContextType('url'); setView('assistant'); }}
            onAnalyzePolicy={(u) => { setPolicyPrefill(u); setView('policy'); }}
          />
        )}
        {view === 'status' && <SystemStatus health={health} healthError={healthError} />}
        {view === 'policy' && (
          <PolicyAnalyzer
            result={policyResult}
            onResult={handlePolicyResult}
            prefillUrl={policyPrefill}
            aiEnabled={Boolean(health?.ai?.enabled)}
            onAskAi={() => { setContextType('policy'); setView('assistant'); }}
          />
        )}
        {view === 'assistant' && (
          <AiAssistant
            urlResult={urlResult}
            policyResult={policyResult}
            messages={messages}
            setMessages={setMessages}
            contextType={contextType}
            setContextType={setContextType}
            health={health}
          />
        )}
        {view === 'history' && (
          <HistoryPanel refreshKey={historyKey} onOpenUrl={(u) => { setInitialUrl(u); setView('scan'); }} />
        )}
      </main>
    </div>
  );
}
