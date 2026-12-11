import React, { useState } from 'react';
import { Box, Button, Heading, Inline, Label, Link, Lozenge, Select, Stack, Text, TextArea, Textfield } from '@forge/react';
import { formatDate, sourceLabel } from '../lib/format.js';

export function textValue(event) {
  if (typeof event === 'string') return event;
  return event?.target?.value ?? '';
}

export function selectedValue(option, fallback = 'accepted') {
  if (!option) return fallback;
  if (typeof option === 'string') return option;
  return option.value || fallback;
}

export function checkedValue(event, current) {
  if (typeof event === 'boolean') return event;
  if (typeof event?.target?.checked === 'boolean') return event.target.checked;
  return !current;
}

const STATUS_OPTIONS = [
  { label: 'Accepted', value: 'accepted' },
  { label: 'Proposed', value: 'proposed' },
  { label: 'Superseded', value: 'superseded' },
];

function confidenceAppearance(label) {
  if (label === 'high') return 'success';
  if (label === 'medium') return 'inprogress';
  return 'default';
}

function statusAppearance(status) {
  if (status === 'accepted') return 'success';
  if (status === 'proposed') return 'inprogress';
  if (status === 'superseded') return 'removed';
  return 'default';
}

export function SourceNotes({ sources = [] }) {
  if (!sources.length) return null;
  return (
    <Stack space="space.050">
      {sources.map((item) => (
        <Text key={item.id} size="small">
          {`${item.id}: ${item.status}. ${item.detail || ''}`}
        </Text>
      ))}
    </Stack>
  );
}

export function DecisionCard({ match }) {
  const decision = match.decision || match;
  const when = formatDate(decision.decidedAt);
  const who = decision.decidedBy?.displayName || 'the team';
  return (
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="center">
        {match.label ? <Lozenge appearance={confidenceAppearance(match.label)}>{match.label}</Lozenge> : null}
        {decision.status ? <Lozenge appearance={statusAppearance(decision.status)}>{decision.status}</Lozenge> : null}
      </Inline>
      <Heading size="xsmall">{decision.title}</Heading>
      <Text>{decision.summary}</Text>
      {decision.rationale ? <Text size="small">{decision.rationale}</Text> : null}
      {decision.status === 'superseded' && decision.supersededBy?.title ? (
        <Text size="small">{`Superseded by “${decision.supersededBy.title}”`}</Text>
      ) : null}
      <Text size="small">{`Decided by ${who}${when ? ` · ${when}` : ''}`}</Text>
      <Text size="small">{sourceLabel(decision.source)}</Text>
      {decision.source?.url ? (
        <Link href={decision.source.url} openNewTab>
          Open the source
        </Link>
      ) : null}
      {match.reasons?.length ? <Text size="small">{match.reasons.join(' · ')}</Text> : null}
    </Stack>
  );
}

export function RecordForm({ projectKey, superseding = null, onSave, onCancel, saving }) {
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [rationale, setRationale] = useState('');
  const [status, setStatus] = useState('accepted');

  return (
    <Stack space="space.100">
      {superseding ? (
        <Text size="small">{`Superseding: “${superseding.title}”`}</Text>
      ) : null}
      <Label labelFor="decision-title">Decision</Label>
      <Textfield
        id="decision-title"
        value={title}
        placeholder="Use Redis for session storage, not Memcached"
        onChange={(event) => setTitle(textValue(event))}
      />
      <Label labelFor="decision-summary">What was decided</Label>
      <TextArea
        id="decision-summary"
        value={summary}
        placeholder="The short version a future reader should trust."
        onChange={(event) => setSummary(textValue(event))}
      />
      <Label labelFor="decision-why">Why</Label>
      <Textfield
        id="decision-why"
        value={rationale}
        placeholder="Optional. The constraint that made this the right call."
        onChange={(event) => setRationale(textValue(event))}
      />
      <Label labelFor="decision-status">Status</Label>
      <Select
        id="decision-status"
        inputId="decision-status"
        options={STATUS_OPTIONS}
        value={STATUS_OPTIONS.find((option) => option.value === status)}
        onChange={(option) => setStatus(selectedValue(option))}
      />
      {projectKey ? <Text size="small">{`Filed under ${projectKey}`}</Text> : null}
      <Inline space="space.100">
        <Button
          appearance="primary"
          isDisabled={saving}
          onClick={() =>
            onSave({
              title,
              summary,
              rationale,
              status,
              projectKey,
              ...(superseding
                ? {
                    supersedesId: superseding.id,
                    supersedesTitle: superseding.title,
                    supersedesSummary: superseding.summary,
                    supersedesSourceUrl: superseding.source?.url || null,
                    supersedesByName: superseding.decidedBy?.displayName || null,
                  }
                : {}),
            })
          }
        >
          Save decision
        </Button>
        <Button appearance="subtle" onClick={onCancel}>
          Cancel
        </Button>
      </Inline>
    </Stack>
  );
}

export function CardFrame({ children }) {
  return (
    <Box backgroundColor="color.background.neutral" padding="space.150">
      {children}
    </Box>
  );
}
