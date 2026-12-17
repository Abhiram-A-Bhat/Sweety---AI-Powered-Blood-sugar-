import { useState } from 'react';
import { AI_DISCLAIMER } from '../lib/ai';
import { Pulse } from './ui';

/** "Explain this report": asks the AI for a short plain-language reading of the report. */
export default function AiExplain({ load, disclaimer = AI_DISCLAIMER }) {
  const [state, setState] = useState({ status: 'idle', text: '', error: '' });
  const loading = state.status === 'loading';

  async function run() {
    setState({ status: 'loading', text: '', error: '' });
    try {
      const { text } = await load();
      setState({ status: 'done', text, error: '' });
    } catch (err) {
      setState({ status: 'error', text: '', error: err.message });
    }
  }

  return (
    <section className="ai-explain glass" aria-label="AI explanation">
      {state.status !== 'done' && (
        <button type="button" className={`btn btn-quiet${loading ? ' is-busy' : ''}`} onClick={run} disabled={loading}>
          {loading && <Pulse />}
          {loading ? 'Reading your numbers…' : 'Explain this report'}
        </button>
      )}
      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}
      {state.status === 'done' && (
        <>
          <div className="ai-text" aria-live="polite">
            {state.text.split(/\n+/).map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
          <p className="ai-disclaimer">{disclaimer}</p>
        </>
      )}
    </section>
  );
}
