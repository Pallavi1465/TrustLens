import { useState, useRef, useEffect } from 'react';
import { askAi } from '../api.js';
import FormattedText from './FormattedText.jsx';
import Spinner from './Spinner.jsx';
import { SendIcon, SparkIcon } from './Icons.jsx';

const SUGGESTIONS = {
  url: ['Is this website safe to use?', 'Which issue is the most serious?', 'Can I enter my password here?'],
  policy: ['Does this policy sell my data?', 'How can I delete my data?', 'What are the biggest privacy concerns?'],
  none: ['Is HTTPS enough to trust a site?', 'How do I spot a phishing link?', 'What are tracking cookies?'],
};

export default function AiAssistant({ urlResult, policyResult, messages, setMessages, contextType, setContextType, health }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, loading]);

  function buildContext() {
    if (contextType === 'url' && urlResult) return { type: 'url', data: urlResult };
    if (contextType === 'policy' && policyResult) return { type: 'policy', data: policyResult };
    return null;
  }

  async function send(q = question) {
    const text = q.trim();
    if (!text || loading) return;
    setQuestion('');
    setMessages((m) => [...m, { role: 'user', text }]);
    setLoading(true);
    try {
      const res = await askAi(text, buildContext());
      setMessages((m) => [...m, { role: 'assistant', text: res.answer, source: res.source, model: res.model, note: res.note }]);
    } catch (err) {
      setMessages((m) => [...m, { role: 'error', text: err.message }]);
    } finally {
      setLoading(false);
    }
  }

  const aiOn = health?.ai?.enabled;
  const effectiveType = buildContext()?.type || 'none';

  return (
    <section className="view">
      <header className="view-header">
        <h1>AI Assistant</h1>
        <p>Ask questions about website risks and privacy policies and get simple, practical explanations.</p>
      </header>

      <div className="card chat-card">
        <div className="chat-toolbar">
          <label>
            Context:
            <select value={contextType} onChange={(e) => setContextType(e.target.value)}>
              <option value="none">General question</option>
              <option value="url" disabled={!urlResult}>Last website scan {urlResult ? `(${urlResult.hostname})` : '(none yet)'}</option>
              <option value="policy" disabled={!policyResult}>Last privacy policy {policyResult ? '' : '(none yet)'}</option>
            </select>
          </label>
          <span className={`source-tag ${aiOn ? 'ai' : ''}`}>{aiOn ? `AI · ${health.ai.model}` : 'Rule-based mode (no AI key)'}</span>
        </div>

        <div className="chat-window">
          {messages.length === 0 && (
            <div className="chat-empty">
              <SparkIcon width={32} height={32} />
              <p>Ask anything about web safety or your latest analysis.</p>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`msg msg-${m.role}`}>
              {m.role === 'assistant' && (
                <div className="msg-meta">
                  <span className={`source-tag ${m.source === 'ai' ? 'ai' : ''}`}>{m.source === 'ai' ? `AI-generated · ${m.model}` : 'Rule-based answer (not AI)'}</span>
                </div>
              )}
              {m.role === 'assistant' ? <FormattedText text={m.text} /> : <p>{m.text}</p>}
              {m.note && <p className="msg-note">{m.note}</p>}
            </div>
          ))}
          {loading && <div className="msg msg-assistant"><Spinner text="Thinking…" /></div>}
          <div ref={endRef} />
        </div>

        <div className="suggestions">
          {SUGGESTIONS[effectiveType].map((s) => (
            <button key={s} className="chip" onClick={() => send(s)} disabled={loading}>{s}</button>
          ))}
        </div>

        <form className="chat-input" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Type your question…" maxLength={1000} aria-label="Question" />
          <button className="btn btn-primary" type="submit" disabled={loading || !question.trim()}><SendIcon /> Ask</button>
        </form>
      </div>
    </section>
  );
}
