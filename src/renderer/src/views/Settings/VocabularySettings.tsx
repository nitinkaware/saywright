import { ChevronDown, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  buildVocabularyGeneratorPrompt, createVocabularyEntry, formatSpokenLikeInput, parseSpokenLikeInput,
  type VocabularyEntry
} from '../../../../shared/vocabulary';
import { Button } from '../../components/Button/Button';
import { Field, TextArea } from '../../components/Field/Field';
import { Group, Row } from '../../components/Group/Group';
import { Switch } from '../../components/Switch/Switch';
import { useAppStore } from '../../state/appStore';

export function VocabularySettings({ setSavedLabel, setError }: {
  setSavedLabel: (message: string) => void;
  setError: (message: string) => void;
}) {
  const vocabulary = useAppStore((s) => s.vocabulary);
  const setVocabulary = useAppStore((s) => s.setVocabulary);
  const [vocabularyForm, setVocabularyForm] = useState<VocabularyEntry[]>(vocabulary);
  const [spokenLikeDrafts, setSpokenLikeDrafts] = useState<Record<string, string>>({});
  const [importText, setImportText] = useState('');
  const [exportText, setExportText] = useState('');
  const [expandedId, setExpandedId] = useState('');

  useEffect(() => {
    setVocabularyForm(vocabulary);
    setSpokenLikeDrafts(Object.fromEntries(
      vocabulary.map((entry) => [entry.id, formatSpokenLikeInput(entry.spokenLike)])
    ));
  }, [vocabulary]);

  const persistVocabulary = async (entries: VocabularyEntry[]): Promise<void> => {
    try {
      setError('');
      const savedVocabulary = await window.saywright.saveVocabulary(entries);
      setVocabulary(savedVocabulary);
      setSavedLabel('Saved');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save vocabulary.');
    }
  };

  const updateVocabularyEntry = <K extends keyof VocabularyEntry>(
    id: string,
    key: K,
    value: VocabularyEntry[K]
  ): VocabularyEntry[] => {
    const updatedAt = new Date().toISOString();
    const nextVocabulary = vocabularyForm.map((entry) =>
      entry.id === id ? { ...entry, [key]: value, updatedAt } : entry
    );
    setVocabularyForm(nextVocabulary);
    return nextVocabulary;
  };

  const persistVocabularyField = <K extends keyof VocabularyEntry>(
    id: string,
    key: K,
    value: VocabularyEntry[K]
  ): void => {
    const nextVocabulary = updateVocabularyEntry(id, key, value);
    void persistVocabulary(nextVocabulary);
  };

  const handleAddVocabulary = (): void => {
    const nextEntry = createVocabularyEntry({ term: 'New term', context: '' });
    const nextVocabulary = [...vocabularyForm, nextEntry];
    setExpandedId(nextEntry.id);
    setVocabularyForm(nextVocabulary);
    setSpokenLikeDrafts((drafts) => ({ ...drafts, [nextEntry.id]: '' }));
    void persistVocabulary(nextVocabulary);
  };

  const handleDeleteVocabulary = (id: string): void => {
    setExpandedId('');
    const nextVocabulary = vocabularyForm.filter((entry) => entry.id !== id);
    setVocabularyForm(nextVocabulary);
    setSpokenLikeDrafts((drafts) => {
      const nextDrafts = { ...drafts };
      delete nextDrafts[id];
      return nextDrafts;
    });
    void persistVocabulary(nextVocabulary);
  };

  const handleImportVocabulary = async (): Promise<void> => {
    try {
      setError('');
      const importedVocabulary = await window.saywright.importVocabularyJson(importText);
      setVocabulary(importedVocabulary);
      setVocabularyForm(importedVocabulary);
      setImportText('');
      setExportText('');
      setSavedLabel('Saved');
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : 'Unable to import vocabulary.');
    }
  };

  const handleExportVocabulary = async (): Promise<void> => {
    try {
      setError('');
      const exportedVocabulary = await window.saywright.exportVocabularyJson();
      setExportText(exportedVocabulary);
      await window.saywright.writeClipboard(exportedVocabulary);
      setSavedLabel('Export copied');
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : 'Unable to export vocabulary.');
    }
  };

  const handleCopyVocabularyPrompt = async (): Promise<void> => {
    try {
      setError('');
      await window.saywright.writeClipboard(buildVocabularyGeneratorPrompt());
      setSavedLabel('Prompt copied');
    } catch (copyError) {
      setError(copyError instanceof Error ? copyError.message : 'Unable to copy vocabulary prompt.');
    }
  };

  return (
    <Group
      title="Vocabulary"
      actions={<>
        <Button size="small" onClick={() => void handleCopyVocabularyPrompt()}>Copy prompt</Button>
        <Button size="small" variant="primary" onClick={handleAddVocabulary}>Add term</Button>
      </>}
    >
      {vocabularyForm.length ? vocabularyForm.map((entry) => {
        const expanded = expandedId === entry.id;
        const editorId = `vocabulary-editor-${entry.id}`;
        const Icon = expanded ? ChevronDown : ChevronRight;

        return (
          <div className="vocabulary-entry" key={entry.id}>
            <button
              className="vocabulary-entry__summary"
              type="button"
              aria-expanded={expanded}
              aria-controls={expanded ? editorId : undefined}
              onClick={() => setExpandedId(expanded ? '' : entry.id)}
            >
              <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>
                <strong>{entry.term || 'Untitled term'}</strong>
                {entry.spokenLike.length > 0 && (
                  <small>Heard as {formatSpokenLikeInput(entry.spokenLike)}</small>
                )}
              </span>
              {!entry.enabled && <small className="vocabulary-entry__disabled">Disabled</small>}
            </button>
            {expanded && (
              <div id={editorId} className="vocabulary-entry__editor">
                <Row label="Term" htmlFor={`${editorId}-term`} control={
                  <Field
                    id={`${editorId}-term`}
                    value={entry.term}
                    onChange={(event) => updateVocabularyEntry(entry.id, 'term', event.target.value)}
                    onBlur={(event) => persistVocabularyField(entry.id, 'term', event.target.value)}
                  />
                } />
                <Row label="Heard as" htmlFor={`${editorId}-heard-as`} control={
                  <Field
                    id={`${editorId}-heard-as`}
                    value={spokenLikeDrafts[entry.id] ?? ''}
                    onChange={(event) => setSpokenLikeDrafts((drafts) => ({ ...drafts, [entry.id]: event.target.value }))}
                    onBlur={(event) => persistVocabularyField(entry.id, 'spokenLike', parseSpokenLikeInput(event.target.value))}
                  />
                } />
                <Row label="Context" htmlFor={`${editorId}-context`} stacked control={
                  <TextArea
                    id={`${editorId}-context`}
                    value={entry.context}
                    rows={3}
                    onChange={(event) => updateVocabularyEntry(entry.id, 'context', event.target.value)}
                    onBlur={(event) => persistVocabularyField(entry.id, 'context', event.target.value)}
                  />
                } />
                <Row label="Enabled" htmlFor={`${editorId}-enabled`} control={
                  <Switch
                    id={`${editorId}-enabled`}
                    checked={entry.enabled}
                    onChange={(event) => persistVocabularyField(entry.id, 'enabled', event.target.checked)}
                  />
                } />
                <div className="vocabulary-entry__actions">
                  <Button size="small" variant="destructive" onClick={() => handleDeleteVocabulary(entry.id)}>
                    Delete term
                  </Button>
                </div>
              </div>
            )}
          </div>
        );
      }) : <p className="text-footnote vocabulary-empty">No vocabulary terms yet</p>}
      <div className="vocabulary-io">
        <Row label="Import JSON" htmlFor="vocabulary-import" stacked control={
          <TextArea id="vocabulary-import" rows={3} value={importText} onChange={(event) => setImportText(event.target.value)} />
        } />
        <div className="vocabulary-entry__actions">
          <Button
            size="small"
            variant="primary"
            disabled={!importText.trim()}
            onClick={() => void handleImportVocabulary()}
          >
            Import
          </Button>
          <Button size="small" onClick={() => void handleExportVocabulary()}>Export</Button>
        </div>
        {exportText && <Row label="Export JSON" htmlFor="vocabulary-export" stacked control={
          <TextArea id="vocabulary-export" value={exportText} rows={4} readOnly />
        } />}
      </div>
    </Group>
  );
}
