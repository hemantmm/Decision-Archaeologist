import assert from 'node:assert/strict';
import test from 'node:test';
import { seedDecisions } from '../src/data/seedDecisions.js';
import { confidenceLabel, rankDecisions } from '../src/lib/rank.js';

const NOW = Date.parse('2026-01-15T00:00:00.000Z');

const REDIS_QUESTION = 'Why don’t we use Redis for the new rate limiter? Memcached kept dropping sessions.';
const DYNAMO_QUESTION = 'Should we switch the billing service to DynamoDB?';

test('a Redis debate ranks the Redis decision first, at high confidence', () => {
  const ranked = rankDecisions(REDIS_QUESTION, seedDecisions(), { now: NOW });
  assert.equal(ranked[0].decision.id, 'seed-redis-sessions');
  assert.equal(ranked[0].label, 'high');
  assert.ok(ranked[0].confidence >= 0.72);
  assert.ok(ranked[0].matchedTerms.includes('redis'));
  assert.ok(ranked[0].matchedTerms.includes('memcached'));
  assert.ok(ranked.every((match) => match.decision.id !== 'seed-postgres-billing'));
});

test('a billing question ranks Postgres over Redis', () => {
  const ranked = rankDecisions(DYNAMO_QUESTION, seedDecisions(), { now: NOW });
  assert.equal(ranked[0].decision.id, 'seed-postgres-billing');
  assert.ok(ranked[0].confidence >= 0.5);
  assert.ok(ranked[0].decision.id !== 'seed-redis-sessions');
});

test('an accepted decision outranks an otherwise identical superseded one', () => {
  const accepted = {
    id: 'accepted',
    title: 'Use Redis for session storage, not Memcached',
    summary: 'Session data and rate-limit counters live in Redis.',
    status: 'accepted',
    decidedAt: '2024-03-14T00:00:00.000Z',
  };
  const superseded = { ...accepted, id: 'old', status: 'superseded', title: 'Use Redis for session storage, not Memcached' };
  const ranked = rankDecisions(REDIS_QUESTION, [superseded, accepted], { now: NOW, limit: 2 });
  assert.equal(ranked[0].decision.id, 'accepted');
  assert.ok(ranked[0].confidence > ranked[1].confidence);
  assert.match(ranked[1].reasons.join(' '), /Superseded/);
});

test('empty, stopword, and unrelated questions return no match', () => {
  const decisions = seedDecisions();
  assert.deepEqual(rankDecisions('', decisions, { now: NOW }), []);
  assert.deepEqual(rankDecisions('why do we the and for', decisions, { now: NOW }), []);
  assert.deepEqual(rankDecisions('Update the readme typos before Friday', decisions, { now: NOW }), []);
});

test('a single vague word stays below medium confidence', () => {
  const ranked = rankDecisions('cache', seedDecisions(), { now: NOW });
  assert.ok(ranked.length <= 1);
  if (ranked.length === 1) {
    assert.equal(ranked[0].label, 'low');
    assert.ok(ranked[0].confidence < 0.5);
  }
});

test('the same project raises confidence, and limit is respected', () => {
  const decision = {
    id: 'local',
    title: 'Use Redis for session storage, not Memcached',
    summary: 'Session data and rate-limit counters live in Redis.',
    status: 'accepted',
    projectKey: 'PLAT',
    decidedAt: '2024-03-14T00:00:00.000Z',
  };
  const here = rankDecisions(REDIS_QUESTION, [decision], { now: NOW, projectKey: 'PLAT' });
  const elsewhere = rankDecisions(REDIS_QUESTION, [decision], { now: NOW, projectKey: 'OTHER' });
  assert.ok(here[0].confidence > elsewhere[0].confidence);
  assert.match(here[0].reasons.join(' '), /this project/);

  const limited = rankDecisions('redis memcached session cache postgres dynamodb billing', seedDecisions(), {
    now: NOW,
    limit: 2,
    minConfidence: 0,
  });
  assert.ok(limited.length <= 2);
});

test('an exact title inside the question is called out', () => {
  const ranked = rankDecisions(
    'Have we decided to use Redis for session storage, not Memcached on the new limiter?',
    seedDecisions(),
    { now: NOW },
  );
  assert.equal(ranked[0].decision.id, 'seed-redis-sessions');
  assert.match(ranked[0].reasons.join(' '), /title appears/);
});

test('confidence labels use stable cutoffs', () => {
  assert.equal(confidenceLabel(0.72), 'high');
  assert.equal(confidenceLabel(0.5), 'medium');
  assert.equal(confidenceLabel(0.49), 'low');
});
