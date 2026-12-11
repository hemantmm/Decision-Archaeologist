import assert from 'node:assert/strict';
import test from 'node:test';
import { adfToText, searchTerms, stripHtml, tokenize } from '../src/lib/text.js';
import { commentsToDecisions, parseDecisionComment } from '../src/lib/markers.js';
import { detectDebate, eventTouchesText } from '../src/lib/debate.js';
import { buildCql, buildJql, quoteTerm } from '../src/lib/queries.js';
import { dedupeDecisions, mergeCommentLists, splitFindings } from '../src/lib/pipeline.js';
import { pagesToDecisions, parseTeamworkGraphComments } from '../src/lib/normalize.js';
import { decisionFromInput, formatDate, markSuperseded, publicMatch, sourceLabel } from '../src/lib/format.js';
import { forgeLlmEnabled, llmStatus } from '../src/lib/llm.js';
import { noticeToAdf, recordToAdf } from '../src/lib/commentDoc.js';

test('tokenize keeps technical words and drops stopwords', () => {
  assert.deepEqual(tokenize("Why don't we use Redis for the new rate limiter?"), ['redis', 'rate', 'limit']);
  assert.deepEqual(tokenize('sessions'), ['session']);
});

test('search terms prefer the longer distinctive words', () => {
  const terms = searchTerms('Redis sessions and memcached eviction');
  assert.equal(terms[0], 'memcached');
  assert.ok(terms.includes('redis'));
  assert.ok(terms.length <= 4);
});

test('ADF and highlighted excerpts become plain text', () => {
  const text = adfToText({
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Use Redis' }] },
      { type: 'paragraph', content: [{ type: 'mention', attrs: { text: '@Priya' } }, { type: 'text', text: 'agreed' }] },
    ],
  });
  assert.match(text, /Use Redis/);
  assert.match(text, /@Priya/);
  assert.equal(stripHtml('@@@hl@@@Redis@@@endhl@@@ &amp; <b>cache</b>'), 'Redis & cache');
});

test('decision comments parse, and ordinary comments do not', () => {
  const parsed = parseDecisionComment('DECISION: Use Redis for sessions\nCounters live in Redis.\nRationale: One cache is enough.');
  assert.equal(parsed.title, 'Use Redis for sessions');
  assert.match(parsed.summary, /Counters live in Redis/);
  assert.match(parsed.rationale, /One cache is enough/);
  assert.equal(parseDecisionComment('[decision] Keep the public API on REST'), null);
  assert.equal(parseDecisionComment('Looks good to me'), null);

  const bracket = parseDecisionComment('[decision]: Keep the public API on REST\nClients already use OpenAPI.');
  assert.equal(bracket.title, 'Keep the public API on REST');
});

test('comments become decisions with author, date, and link', () => {
  const decisions = commentsToDecisions(
    [
      {
        id: '10001',
        text: 'DECISION: Use Redis for sessions\nRate-limit counters live there too.',
        created: '2024-03-14T16:00:00.000Z',
        author: { accountId: 'abc', displayName: 'Priya Shah' },
      },
      { id: '10002', text: 'Shipping today.', author: { displayName: 'Sam' } },
    ],
    { issueKey: 'PLAT-12', projectKey: 'PLAT', siteUrl: 'https://demo.atlassian.net' },
  );
  assert.equal(decisions.length, 1);
  assert.equal(decisions[0].decidedBy.displayName, 'Priya Shah');
  assert.equal(decisions[0].source.url, 'https://demo.atlassian.net/browse/PLAT-12?focusedCommentId=10001');
  assert.equal(decisions[0].source.issueKey, 'PLAT-12');
});

test('debate cues catch a reopened argument and ignore routine edits', () => {
  assert.equal(detectDebate("Why don't we use Redis here?").isDebate, true);
  assert.equal(detectDebate('Should we switch the ledger to DynamoDB?').isDebate, true);
  assert.equal(detectDebate("Didn't we already decide this?").isDebate, true);
  assert.equal(detectDebate('Update the README typos.').isDebate, false);
  assert.equal(eventTouchesText({ eventType: 'avi:jira:created:issue' }), true);
  assert.equal(eventTouchesText({ changelog: { items: [{ field: 'assignee' }] } }), false);
  assert.equal(eventTouchesText({ changelog: { items: [{ field: 'summary' }] } }), true);
});

test('search queries quote terms and drop injection characters', () => {
  assert.equal(quoteTerm('redis" OR text ~ "admin'), '"redisortextadmin"');
  const jql = buildJql(['redis', 'memcached']);
  assert.equal(jql, '(text ~ "redis" OR text ~ "memcached") ORDER BY updated DESC');
  assert.match(buildCql(['redis']), /label = "decision"/);
  assert.equal(buildJql([]), null);
});

test('the same decision from the log and Confluence collapses, keeping the person and the link', () => {
  const merged = dedupeDecisions([
    {
      id: 'seed-redis-sessions',
      title: 'Use Redis for session storage, not Memcached',
      summary: 'Session data lives in Redis.',
      decidedBy: { displayName: 'Priya Shah' },
      decidedAt: '2024-03-14T00:00:00.000Z',
      source: { type: 'seed', url: null },
    },
    ...pagesToDecisions(
      [
        {
          id: '42',
          title: 'ADR-014: Use Redis for session storage, not Memcached',
          excerpt: '@@@hl@@@Redis@@@endhl@@@ holds sessions.',
          url: '/wiki/spaces/ENG/pages/42/ADR-014',
        },
      ],
      'https://demo.atlassian.net',
    ),
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].decidedBy.displayName, 'Priya Shah');
  assert.equal(merged[0].source.url, 'https://demo.atlassian.net/wiki/spaces/ENG/pages/42/ADR-014');
});

test('findings on the current issue stay out of the related list', () => {
  const findings = splitFindings({
    decisions: [
      {
        id: 'here',
        title: 'Use Redis for session storage, not Memcached',
        summary: 'Session data and rate-limit counters live in Redis. Memcached was rejected.',
        status: 'accepted',
        decidedAt: '2024-03-14T00:00:00.000Z',
        source: { type: 'jira-comment', issueKey: 'PLAT-9' },
      },
      {
        id: 'elsewhere',
        title: 'Keep the billing ledger on Postgres, not DynamoDB',
        summary: 'The billing ledger stays on Postgres. DynamoDB was rejected for reconciliation.',
        status: 'accepted',
        decidedAt: '2024-11-02T00:00:00.000Z',
        source: { type: 'confluence-page' },
      },
    ],
    query: 'Should we switch the billing ledger to DynamoDB instead of Postgres?',
    issueKey: 'PLAT-9',
    now: Date.parse('2026-01-15T00:00:00.000Z'),
  });
  assert.ok(findings.capturedHere.some((decision) => decision.id === 'here'));
  assert.ok(findings.related.every((match) => match.decision.source?.issueKey !== 'PLAT-9'));
  assert.equal(findings.related[0].decision.id, 'elsewhere');
});

test('Teamwork Graph comments merge onto the REST comment and keep the display name', () => {
  const merged = mergeCommentLists(
    [
      {
        id: '100',
        text: 'DECISION: Use Redis for sessions',
        author: { accountId: 'abc', displayName: 'Priya Shah' },
      },
    ],
    parseTeamworkGraphComments({
      data: {
        jiraWorkItemComments: {
          edges: [
            {
              node: {
                id: 'ari:cloud:jira:site:comment/100',
                content: 'DECISION: Use Redis for sessions',
                createdAt: '2024-03-14T16:00:00.000Z',
                webUrl: 'https://demo.atlassian.net/browse/PLAT-1?focusedCommentId=100',
                deleted: false,
                author: { id: 'ari:cloud:identity::user/abc', name: 'Graph Name' },
              },
            },
          ],
        },
      },
    }),
  );
  assert.equal(merged.length, 1);
  assert.equal(merged[0].via, 'teamwork-graph');
  assert.equal(merged[0].author.displayName, 'Priya Shah');
  assert.equal(merged[0].webUrl, 'https://demo.atlassian.net/browse/PLAT-1?focusedCommentId=100');
});

test('recording requires a title and a summary, and dates format in UTC', () => {
  assert.throws(() => decisionFromInput({ title: 'No', summary: '' }), /title and a summary/);
  const decision = decisionFromInput(
    { title: 'Use Redis', summary: 'Sessions live in Redis.', status: 'nope', projectKey: 'plat' },
    { accountId: 'abc', displayName: 'Priya Shah' },
  );
  assert.equal(decision.status, 'accepted');
  assert.equal(decision.projectKey, 'PLAT');
  assert.equal(decision.decidedBy.displayName, 'Priya Shah');
  assert.equal(formatDate('2024-03-14T00:00:00.000Z'), '14 Mar 2024');
  assert.equal(sourceLabel({ type: 'jira-comment', via: 'teamwork-graph' }), 'Jira comment · Teamwork Graph');
});

test('posted comments are valid ADF and the LLM flag stays off', () => {
  const decision = decisionFromInput(
    { title: 'Use Redis', summary: 'Sessions live in Redis.', rationale: 'One cache.' },
    { displayName: 'Priya Shah' },
  );
  const doc = recordToAdf(decision);
  assert.equal(doc.type, 'doc');
  assert.equal(doc.version, 1);
  assert.match(JSON.stringify(doc), /DECISION: Use Redis/);
  const note = noticeToAdf({
    decision,
    label: 'high',
    matchedTerms: ['redis', 'session'],
    reasons: [],
  });
  assert.match(JSON.stringify(note), /already settled/);
  assert.equal(forgeLlmEnabled({ ENABLE_FORGE_LLM: 'false' }), false);
  assert.equal(forgeLlmEnabled({ ENABLE_FORGE_LLM: 'true' }), true);
  assert.match(llmStatus({}).reason, /Rovo/);
  assert.match(llmStatus({ ENABLE_FORGE_LLM: 'true' }).reason, /not installed/);
});

test('superseding a decision marks status and preserves replacement metadata', () => {
  const original = decisionFromInput(
    { title: 'Use Memcached for sessions', summary: 'Memcached holds session tokens.' },
    { displayName: 'Priya Shah' },
  );
  const replacement = decisionFromInput(
    { title: 'Use Redis for session storage, not Memcached', summary: 'Sessions live in Redis.' },
    { displayName: 'Elena Vogt' },
  );
  const superseded = markSuperseded(
    original,
    {
      supersededById: replacement.id,
      supersededByTitle: replacement.title,
      reason: 'Memcached eviction was unpredictable.',
      at: '2026-01-10T00:00:00.000Z',
    },
    { displayName: 'Elena Vogt' },
  );
  assert.equal(superseded.status, 'superseded');
  assert.equal(superseded.supersededBy.id, replacement.id);
  assert.equal(superseded.supersededBy.title, replacement.title);
  assert.equal(superseded.supersededBy.by, 'Elena Vogt');

  const match = publicMatch({
    decision: superseded,
    confidence: 0.7,
    label: 'medium',
    matchedTerms: ['memcached'],
    reasons: ['Superseded'],
  });
  assert.equal(match.id, original.id);
  assert.equal(match.supersededBy.title, replacement.title);

  const deduped = dedupeDecisions([
    superseded,
    ...pagesToDecisions(
      [{ id: '99', title: 'ADR-002: Use Memcached for sessions', excerpt: 'Old page', url: '/wiki/pages/99' }],
      'https://demo.atlassian.net',
    ),
  ]);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].status, 'superseded');
  assert.equal(deduped[0].supersededBy.title, replacement.title);
});
