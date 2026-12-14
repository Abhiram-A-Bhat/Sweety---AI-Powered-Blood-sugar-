import { useState } from 'react';
import { api } from '../lib/api';

/**
 * "142 after lunch yesterday" -> a filled-in reading form. Nothing is saved
 * here: the person checks the form and presses Save reading.
 */
export default function QuickEntry({ onDraft }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  async function submit(event) {
    event.preventDefault();
    if (!text.trim()) {
      setMessage({ type: 'error', text: 'Please type a reading.' });
      return;
    }
    setBusy(true);
    setMessage({ type: '', text: '' });
    try {
      const { draft, errors } = await api.parseReading(text.trim());
      onDraft(draft, errors || {});
      setText('');
      setMessage({ type: 'ok', text: 'Check the details below, then press Save reading.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="quick-entry" onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="quick-entry">Type a reading</label>
        <div className="quick-entry-row">
          <input
            id="quick-entry"
            maxLength={200}
            autoComplete="off"
            placeholder="e.g. 142 after lunch yesterday"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" className="btn btn-quiet" disabled={busy}>
            {busy ? 'Reading…' : 'Fill in the form'}
          </button>
        </div>
      </div>
      {message.type === 'error' && (
        <p className="form-error" role="alert">
          {message.text}
        </p>
      )}
      {message.type === 'ok' && (
        <p className="hint" role="status">
          {message.text}
        </p>
      )}
    </form>
  );
}
