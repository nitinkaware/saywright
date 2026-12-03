import { useEffect, useState } from 'react';
import { Button } from '../../components/Button/Button';
import { PasswordField } from '../../components/Field/Field';
import { Row } from '../../components/Group/Group';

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
    <Row
      label="Groq API key"
      htmlFor="groq-api-key"
      description="Used for Qwen cleanup. Stored with your system key store."
      stacked
      control={
        <div className="settings-key">
          <PasswordField
            id="groq-api-key"
            disabled={busy}
            placeholder={configured ? 'Key saved. Enter a replacement.' : 'gsk_…'}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="settings-key__actions">
            <Button size="small" variant="primary" disabled={busy || !draft.trim()} onClick={() => void updateKey(draft)}>
              Save key
            </Button>
            <Button size="small" disabled={busy || !configured || Boolean(draft)} onClick={() => void testKey()}>
              Test key
            </Button>
            {configured && (
              <Button size="small" variant="destructive" disabled={busy} onClick={() => void updateKey(null)}>
                Remove key
              </Button>
            )}
          </div>
          {message && <div className="text-footnote" role="status">{message}</div>}
        </div>
      }
    />
  );
}
