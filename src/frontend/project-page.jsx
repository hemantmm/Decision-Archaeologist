import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Button,
  EmptyState,
  Heading,
  Inline,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  Textfield,
  Toggle,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { CardFrame, DecisionCard, RecordForm, checkedValue, textValue } from './widgets.jsx';

const App = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [thisProject, setThisProject] = useState(false);
  const [recording, setRecording] = useState(false);
  const [superseding, setSuperseding] = useState(null);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState('');
  const [pendingSupersede, setPendingSupersede] = useState('');
  const [notice, setNotice] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setData(await invoke('listDecisions'));
    } catch (err) {
      setError(err?.message || 'Could not load the decision log.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const save = async (draft) => {
    setSaving(true);
    setError('');
    try {
      const saved = await invoke('recordDecision', draft);
      setRecording(false);
      setSuperseding(null);
      setNotice(
        saved.supersededId
          ? `Saved “${saved.title}” and superseded the earlier decision.`
          : `Saved “${saved.title}” to the decision log.`,
      );
      await load();
    } catch (err) {
      setError(err?.message || 'Could not save that decision.');
    } finally {
      setSaving(false);
    }
  };

  const markOldSuperseded = async (decision) => {
    if (pendingSupersede !== decision.id) {
      setPendingSupersede(decision.id);
      return;
    }
    setSaving(true);
    setError('');
    try {
      await invoke('supersedeDecision', { id: decision.id, title: decision.title });
      setPendingSupersede('');
      setNotice(`Marked “${decision.title}” as superseded.`);
      await load();
    } catch (err) {
      setError(err?.message || 'Could not mark that decision superseded.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    if (pendingDelete !== id) {
      setPendingDelete(id);
      return;
    }
    setSaving(true);
    setError('');
    try {
      await invoke('deleteDecision', { id });
      setPendingDelete('');
      setNotice('Removed that decision from the log.');
      await load();
    } catch (err) {
      setError(err?.message || 'Could not remove that decision.');
    } finally {
      setSaving(false);
    }
  };

  const seed = async () => {
    setSaving(true);
    setError('');
    try {
      const seeded = await invoke('seedDemo');
      setNotice(`Loaded ${seeded.seeded} demo decisions.`);
      await load();
    } catch (err) {
      setError(err?.message || 'Could not load the demo decisions.');
    } finally {
      setSaving(false);
    }
  };

  const toggleWatch = async (event) => {
    const autoComment = checkedValue(event, data?.watch?.autoComment);
    try {
      const watch = await invoke('setWatch', { autoComment });
      setData((current) => ({ ...current, watch }));
    } catch (err) {
      setError(err?.message || 'Could not update the watch setting.');
    }
  };

  if (loading && !data) {
    return (
      <Stack space="space.100">
        <Spinner size="medium" />
        <Text>Opening the decision log.</Text>
      </Stack>
    );
  }

  const projectKey = data?.projectKey;
  const needle = filter.trim().toLowerCase();
  const decisions = (data?.decisions || []).filter((decision) => {
    if (thisProject && projectKey && decision.projectKey && decision.projectKey !== projectKey) return false;
    if (!needle) return true;
    const haystack = `${decision.title} ${decision.summary} ${decision.rationale || ''} ${decision.decidedBy?.displayName || ''}`.toLowerCase();
    return needle.split(/\s+/).every((part) => haystack.includes(part));
  });

  return (
    <Stack space="space.200">
      <Stack space="space.050">
        <Heading size="medium">Decision log</Heading>
        <Text>
          Decisions captured from Jira comments, Confluence decision records, and the issue panel. The log is stored for this app installation.
        </Text>
      </Stack>
      {error ? (
        <SectionMessage appearance="error" title="Log unavailable">
          <Text>{error}</Text>
        </SectionMessage>
      ) : null}
      {notice ? (
        <SectionMessage appearance="success" title="Updated">
          <Text>{notice}</Text>
        </SectionMessage>
      ) : null}

      <Inline space="space.100" alignBlock="center">
        <Toggle id="watch-project" label="Comment when a debate reopens" isChecked={Boolean(data?.watch?.autoComment)} onChange={toggleWatch} />
      </Inline>
      <Text size="small">This setting applies to the whole site. It stays off until someone turns it on.</Text>

      <Textfield value={filter} placeholder="Filter by word, person, or system" onChange={(event) => setFilter(textValue(event))} />
      <Inline space="space.100" alignBlock="center">
        <Toggle id="this-project" label={projectKey ? `Only ${projectKey}` : 'This project'} isChecked={thisProject} onChange={() => setThisProject((value) => !value)} />
        <Button
          appearance="primary"
          onClick={() => {
            setSuperseding(null);
            setRecording((value) => !value);
          }}
        >
          Record a decision
        </Button>
        <Button appearance="subtle" isDisabled={saving} onClick={seed}>
          Load demo decisions
        </Button>
      </Inline>

      {recording ? (
        <CardFrame>
          <RecordForm
            projectKey={projectKey}
            superseding={superseding}
            saving={saving}
            onCancel={() => {
              setRecording(false);
              setSuperseding(null);
            }}
            onSave={save}
          />
        </CardFrame>
      ) : null}

      {decisions.length === 0 ? (
        <EmptyState
          header="Nothing in the log matches"
          description="Record the decision the team just made, or load the demo set used in the Codegeist walkthrough."
          primaryAction={
            <Button appearance="primary" onClick={() => setRecording(true)}>
              Record a decision
            </Button>
          }
          secondaryAction={
            <Button appearance="subtle" isDisabled={saving} onClick={seed}>
              Load demo decisions
            </Button>
          }
        />
      ) : (
        <Stack space="space.150">
          {decisions.map((decision) => (
            <CardFrame key={decision.id}>
              <Stack space="space.100">
                <DecisionCard match={{ decision }} />
                <Inline space="space.100">
                  {decision.status !== 'superseded' ? (
                    <>
                      <Button
                        appearance="subtle"
                        isDisabled={saving}
                        onClick={() => {
                          setSuperseding(decision);
                          setRecording(true);
                        }}
                      >
                        Replace
                      </Button>
                      <Button appearance="subtle" isDisabled={saving} onClick={() => markOldSuperseded(decision)}>
                        {pendingSupersede === decision.id ? 'Confirm supersede' : 'Mark superseded'}
                      </Button>
                    </>
                  ) : null}
                  <Button appearance="subtle" isDisabled={saving} onClick={() => remove(decision.id)}>
                    {pendingDelete === decision.id ? 'Confirm remove' : 'Remove'}
                  </Button>
                </Inline>
              </Stack>
            </CardFrame>
          ))}
        </Stack>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
