import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Heading, Label, Lozenge, SectionMessage, Select, Stack, Text, TextArea, Textfield, useConfig, useProductContext } from '@forge/react';
import { invoke } from '@forge/bridge';
import { formatDate } from '../lib/format.js';

const Config = () => (
  <>
    <Label labelFor="macro-title">Decision</Label>
    <Textfield name="title" isRequired placeholder="Use Redis for session storage, not Memcached" />
    <Label labelFor="macro-summary">What was decided</Label>
    <TextArea name="summary" isRequired placeholder="The short version a future reader should trust." />
    <Label labelFor="macro-rationale">Why</Label>
    <TextArea name="rationale" placeholder="Optional. The constraint that made this the right call." />
    <Label labelFor="macro-decider">Decided by</Label>
    <Textfield name="decidedByName" placeholder="Priya Shah" />
    <Label labelFor="macro-status">Status</Label>
    <Select
      name="status"
      options={[
        { label: 'Accepted', value: 'accepted' },
        { label: 'Proposed', value: 'proposed' },
        { label: 'Superseded', value: 'superseded' },
      ]}
      defaultValue={{ label: 'Accepted', value: 'accepted' }}
    />
  </>
);

function statusOf(value) {
  if (value && typeof value === 'object') return value.value || 'accepted';
  return value || 'accepted';
}

const App = () => {
  const config = useConfig() || {};
  const context = useProductContext();
  const [sync, setSync] = useState('');
  const contentId = context?.extension?.content?.id;

  useEffect(() => {
    if (!config.title || !config.summary || !contentId) return undefined;
    let cancelled = false;
    invoke('syncMacro', {
      title: config.title,
      summary: config.summary,
      rationale: config.rationale,
      decidedByName: config.decidedByName,
      status: statusOf(config.status),
      contentId,
    })
      .then(() => {
        if (!cancelled) setSync('Saved to the decision log.');
      })
      .catch((err) => {
        if (!cancelled) setSync(err?.message || 'Could not save this decision to the log.');
      });
    return () => {
      cancelled = true;
    };
  }, [config.title, config.summary, config.rationale, config.decidedByName, config.status, contentId]);

  if (!config.title || !config.summary) {
    return (
      <SectionMessage appearance="warning" title="This decision record is empty">
        <Text>Open the macro settings and write the decision, what was decided, and who made it.</Text>
      </SectionMessage>
    );
  }

  const status = statusOf(config.status);
  return (
    <Stack space="space.100">
      <InlineStatus status={status} />
      <Heading size="small">{config.title}</Heading>
      <Text>{config.summary}</Text>
      {config.rationale ? <Text size="small">{config.rationale}</Text> : null}
      <Text size="small">
        {`Decided by ${config.decidedByName || 'the team'}${config.decidedAt ? ` · ${formatDate(config.decidedAt)}` : ''}`}
      </Text>
      {sync ? <Text size="small">{sync}</Text> : null}
    </Stack>
  );
};

function InlineStatus({ status }) {
  const appearance = status === 'superseded' ? 'removed' : status === 'proposed' ? 'inprogress' : 'success';
  return <Lozenge appearance={appearance}>{status}</Lozenge>;
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

ForgeReconciler.addConfig(<Config />);
