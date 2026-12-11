import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, { Button, EmptyState, Heading, Inline, SectionMessage, Spinner, Stack, Text, Toggle } from '@forge/react';
import { invoke } from '@forge/bridge';
import { CardFrame, DecisionCard, RecordForm, SourceNotes, checkedValue } from './widgets.jsx';

const App = () => {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [recording, setRecording] = useState(false);
  const [superseding, setSuperseding] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const next = await invoke('investigate');
      setResult(next);
    } catch (err) {
      setError(err?.message || 'The decision search failed.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (draft) => {
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const saved = await invoke('recordDecision', draft);
      setRecording(false);
      setSuperseding(null);
      const actionNote = saved.supersededId ? ' and marked the earlier decision superseded' : '';
      setNotice(
        saved.commentError
          ? `Saved “${saved.title}”${actionNote}. The Jira comment did not post: ${saved.commentError}`
          : `Saved “${saved.title}”${actionNote} and posted it as a decision comment.`,
      );
      await load();
    } catch (err) {
      setError(err?.message || 'Could not save that decision.');
    } finally {
      setSaving(false);
    }
  };

  const seed = async () => {
    setSaving(true);
    setError('');
    try {
      const seeded = await invoke('seedDemo');
      setNotice(`Loaded ${seeded.seeded} demo decisions into the log.`);
      await load();
    } catch (err) {
      setError(err?.message || 'Could not load the demo decisions.');
    } finally {
      setSaving(false);
    }
  };

  const toggleWatch = async (event) => {
    const autoComment = checkedValue(event, result?.watch?.autoComment);
    try {
      const watch = await invoke('setWatch', { autoComment });
      setResult((current) => ({ ...current, watch }));
    } catch (err) {
      setError(err?.message || 'Could not update the watch setting.');
    }
  };

  if (loading && !result) {
    return (
      <Stack space="space.100">
        <Spinner size="medium" />
        <Text>Looking through the decision log, this issue’s comments, Jira, and Confluence.</Text>
      </Stack>
    );
  }

  const related = result?.related || [];
  const captured = result?.capturedHere || [];
  const fallback = (result?.sources || []).filter((item) => item.status === 'fallback' || item.status === 'error');

  return (
    <Stack space="space.200">
      <Stack space="space.050">
        <Heading size="small">Earlier decisions</Heading>
        <Text size="small">
          When this issue reopens an old debate, matching decisions show up here with who decided, when, and the source.
        </Text>
      </Stack>

      {error ? (
        <SectionMessage appearance="error" title="Could not finish the search">
          <Text>{error}</Text>
        </SectionMessage>
      ) : null}
      {notice ? (
        <SectionMessage appearance="success" title="Decision log updated">
          <Text>{notice}</Text>
        </SectionMessage>
      ) : null}
      {fallback.length ? (
        <SectionMessage appearance="warning" title="One source fell back">
          <SourceNotes sources={fallback} />
        </SectionMessage>
      ) : null}

      {related.length ? (
        <Stack space="space.150">
          <SectionMessage appearance="information" title="This was decided before">
            <Stack space="space.100">
              <DecisionCard match={related[0]} />
              {related[0].decision.status !== 'superseded' ? (
                <Button
                  appearance="subtle"
                  onClick={() => {
                    setSuperseding(related[0].decision);
                    setRecording(true);
                  }}
                >
                  Supersede with new decision
                </Button>
              ) : null}
            </Stack>
          </SectionMessage>
          {related.slice(1).map((match) => (
            <CardFrame key={match.decision.id}>
              <Stack space="space.100">
                <DecisionCard match={match} />
                {match.decision.status !== 'superseded' ? (
                  <Button
                    appearance="subtle"
                    onClick={() => {
                      setSuperseding(match.decision);
                      setRecording(true);
                    }}
                  >
                    Supersede with new decision
                  </Button>
                ) : null}
              </Stack>
            </CardFrame>
          ))}
        </Stack>
      ) : !recording ? (
        <EmptyState
          header="No earlier decision matches this issue"
          description="Mark the conclusion on this issue, or load the demo log to see a Redis debate resolve."
          primaryAction={
            <Button appearance="primary" onClick={() => setRecording(true)}>
              Mark as decision
            </Button>
          }
          secondaryAction={
            <Button appearance="subtle" isDisabled={saving} onClick={seed}>
              Load demo decisions
            </Button>
          }
        />
      ) : null}

      {captured.length ? (
        <Stack space="space.100">
          <Heading size="xsmall">Captured on this issue</Heading>
          {captured.map((decision) => (
            <CardFrame key={decision.id}>
              <DecisionCard match={{ decision }} />
            </CardFrame>
          ))}
        </Stack>
      ) : null}

      {recording ? (
        <CardFrame>
          <RecordForm
            projectKey={result?.issue?.projectKey}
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

      <Inline space="space.100">
        {related.length && !recording ? (
          <Button
            appearance="primary"
            onClick={() => {
              setSuperseding(null);
              setRecording(true);
            }}
          >
            Mark as decision
          </Button>
        ) : null}
        <Button appearance="subtle" isDisabled={loading} onClick={load}>
          Refresh
        </Button>
        {related.length ? (
          <Button appearance="subtle" isDisabled={saving} onClick={seed}>
            Load demo decisions
          </Button>
        ) : null}
      </Inline>

      <Inline space="space.100" alignBlock="center">
        <Toggle
          id="watch-debates"
          label="Comment when a debate reopens"
          isChecked={Boolean(result?.watch?.autoComment)}
          onChange={toggleWatch}
        />
      </Inline>
      <Text size="small">
        Off by default. When it is on, a new or updated issue that reopens a settled decision gets one comment. It will not repeat for the same match.
      </Text>
      <SourceNotes sources={result?.sources || []} />
      {result?.llm?.reason ? <Text size="small">{result.llm.reason}</Text> : null}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
