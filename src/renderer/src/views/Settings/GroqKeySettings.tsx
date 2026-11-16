import { useEffect, useState } from 'react';

export function GroqKeySettings() {
  const [configured, setConfigured] = useState(false);
  const [draft, setDraft] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void window.saywright.hasGroqApiKey().then(setConfigured, () => {
      setMessage('Could not check the saved Groq key.');
    });
  }, []);

  async function updateKey(key: string | null): Promise<void> {
    setBusy(true);
    setMessage('');
    try {
      setConfigured(await window.saywright.saveGroqApiKey(key));
      setDraft('');
      setMessage(key ? 'Groq key saved.' : 'Groq key removed.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not update the Groq key.');
    } finally {
      setBusy(false);
    }
  }

  async function testKey(): Promise<void> {
    setBusy(true);
    setMessage('Testing the saved Groq key…');
    try {
      await window.saywright.testGroqApiKey();
      setMessage('Groq key verified with Qwen 3.8 27B.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not test the Groq key.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="settings-row">
      <label className="settings-row__label" htmlFor="groq-api-key">
        Groq API key
        <small>Used for Qwen cleanup. Stored with your system key store.</small>
      </label>
      <div className="settings-groq-key">
        <input
          className="settings-input"
          id="groq-api-key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          disabled={busy}
          placeholder={configured ? 'Key saved. Enter a replacement.' : 'gsk_…'}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <div className="settings-groq-key__actions">
          <button className="ghost-button ghost-button--accent" type="button"
            disabled={busy || !draft.trim()} onClick={() => void updateKey(draft)}>
            Save key
          </button>
          <button className="ghost-button" type="button"
            disabled={busy || !configured || Boolean(draft)} onClick={() => void testKey()}>
            Test key
          </button>
          {configured && (
            <button className="ghost-button" type="button"
              disabled={busy} onClick={() => void updateKey(null)}>
              Remove key
            </button>
          )}
        </div>
        {message && <div className="settings-row__label" role="status">{message}</div>}
      </div>
    </div>
  );
}
