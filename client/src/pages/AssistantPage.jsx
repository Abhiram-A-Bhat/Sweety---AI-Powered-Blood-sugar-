import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { AI_DISCLAIMER } from '../lib/ai';
import { Loading, Pulse, useConfirm } from '../components/ui';

const STARTERS = [
  'What does a fasting reading tell me?',
  'How were my readings this week?',
  'Why might my after-dinner readings be high?',
];

/** Ask Sweety: chat with the assistant, and see or delete what it remembers. */
export default function AssistantPage() {
  const [messages, setMessages] = useState(null);
  const [memories, setMemories] = useState([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const confirm = useConfirm();
  const endRef = useRef(null);

  useEffect(() => {
    api
      .chatHistory()
      .then((res) => {
        setMessages(res.messages);
        setMemories(res.memories);
      })
      .catch((err) => {
        setMessages([]);
        setError(err.message);
      });
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' });
  }, [messages, sending]);

  async function send(content) {
    const message = content.trim();
    // Wait for the saved history, so it can't replace a message sent meanwhile.
    if (!message || sending || messages === null) return;
    setError('');
    setSending(true);
    setText('');
    // Show the message straight away; replace it with the saved turn after.
    setMessages((m) => [...(m || []), { role: 'user', content: message, pending: true }]);
    try {
      const res = await api.sendChat(message);
      setMessages((m) => [
        ...m.filter((x) => !x.pending),
        { role: 'user', content: message },
        { role: 'assistant', content: res.reply },
      ]);
      setMemories(res.memories);
    } catch (err) {
      setMessages((m) => m.filter((x) => !x.pending));
      setText(message); // nothing is lost: it can be sent again
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  async function clearChat() {
    const ok = await confirm({
      title: 'Clear this conversation?',
      body: 'The messages will be deleted. What Sweety remembers about you stays until you forget it below.',
      confirmLabel: 'Clear chat',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.clearChat();
      setMessages([]);
    } catch (err) {
      setError(err.message);
    }
  }

  async function forget(note) {
    try {
      await api.deleteMemory(note.id);
      setMemories((list) => list.filter((m) => m.id !== note.id));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="assistant">
      <header className="page-head">
        <div>
          <h1>Ask Sweety</h1>
          <p className="muted">Ask about blood glucose or your own readings. Sweety gets to know you as you talk.</p>
        </div>
        {messages?.length > 0 && (
          <button type="button" className="btn btn-quiet" onClick={clearChat}>
            Clear chat
          </button>
        )}
      </header>

      <div className="assistant-grid">
        <section className="panel glass chat" aria-label="Conversation">
          {messages === null ? (
            <Loading>Loading conversation…</Loading>
          ) : (
            <ol className="chat-log" aria-live="polite">
              {messages.length === 0 && (
                <li className="chat-empty">
                  <p className="muted">Try one of these:</p>
                  <div className="chat-starters">
                    {STARTERS.map((s) => (
                      <button key={s} type="button" className="btn btn-quiet" onClick={() => send(s)}>
                        {s}
                      </button>
                    ))}
                  </div>
                </li>
              )}
              {messages.map((m, i) => (
                <li key={i} className={`chat-msg from-${m.role}`}>
                  <span className="chat-who">{m.role === 'user' ? 'You' : 'Sweety'}</span>
                  <div className="chat-bubble">
                    {m.content.split(/\n+/).map((line, j) => (
                      <p key={j}>{line}</p>
                    ))}
                  </div>
                </li>
              ))}
              {sending && (
                <li className="chat-msg from-assistant">
                  <span className="chat-who">Sweety</span>
                  <div className="chat-bubble">
                    <Loading>Thinking…</Loading>
                  </div>
                </li>
              )}
              <li ref={endRef} aria-hidden="true" />
            </ol>
          )}

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <form
            className="chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              send(text);
            }}
          >
            <label htmlFor="chat-input" className="visually-hidden">
              Message Sweety
            </label>
            <textarea
              id="chat-input"
              rows={2}
              maxLength={1000}
              placeholder="Ask about your readings or blood glucose…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                // Enter sends; Shift+Enter starts a new line.
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send(text);
                }
              }}
            />
            <button
              type="submit"
              className={`btn btn-primary${sending ? ' is-busy' : ''}`}
              disabled={sending || messages === null}
            >
              {sending && <Pulse />}
              Send
            </button>
          </form>
          <p className="ai-disclaimer">{AI_DISCLAIMER}</p>
        </section>

        <aside className="panel glass memory-panel" aria-labelledby="memory-title">
          <h2 id="memory-title">What Sweety remembers</h2>
          {memories.length === 0 ? (
            <p className="muted">Sweety will remember useful things you tell it, like your routine.</p>
          ) : (
            <ul className="plain-list">
              {memories.map((note) => (
                <li key={note.id}>
                  <span>{note.fact}</span>
                  <button
                    type="button"
                    className="btn btn-link danger"
                    aria-label={`Forget: ${note.fact}`}
                    onClick={() => forget(note)}
                  >
                    Forget
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="hint">You can also say "forget that" in the chat.</p>
        </aside>
      </div>
    </div>
  );
}
