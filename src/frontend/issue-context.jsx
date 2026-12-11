import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, Heading, SectionMessage, Spinner, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import { DecisionCard } from './widgets.jsx';

const App = () => {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setResult(await invoke('investigate'));
    } catch (err) {
      setError(err?.message || 'Could not check earlier decisions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return (
      <Stack space="space.100">
        <Spinner size="small" />
        <Text size="small">Checking the decision log.</Text>
      </Stack>
    );
  }

  if (error) {
    return (
      <SectionMessage appearance="error" title="Decisions unavailable">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }

  const top = result?.related?.[0];
  if (!top) {
    return (
      <Stack space="space.100">
        <Heading size="xsmall">No earlier decision</Heading>
        <Text size="small">Nothing in the log matches this issue yet. The full panel can mark a decision or load the demo set.</Text>
        <Button appearance="subtle" onClick={load}>
          Check again
        </Button>
      </Stack>
    );
  }

  return (
    <Stack space="space.100">
      <SectionMessage appearance="information" title="This was decided before">
        <DecisionCard match={top} />
      </SectionMessage>
      {result.related.length > 1 ? (
        <Text size="small">{`${result.related.length - 1} more match${result.related.length === 2 ? '' : 'es'} in the Decision Archaeologist panel.`}</Text>
      ) : (
        <Text size="small">The full list, sources, and “Mark as decision” are on the Decision Archaeologist issue panel.</Text>
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
