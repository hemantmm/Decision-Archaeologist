const SEED = [
  {
    id: 'seed-redis-sessions',
    title: 'Use Redis for session storage, not Memcached',
    summary:
      'Session data and rate-limit counters live in Redis. Memcached eviction was unpredictable for our key pattern, and we did not want a second cache.',
    rationale:
      'A single Redis cluster already runs for queues. Adding Memcached would double the on-call surface for the same job.',
    status: 'accepted',
    decidedBy: { accountId: null, displayName: 'Priya Shah' },
    decidedAt: '2024-03-14T16:00:00.000Z',
    projectKey: null,
    source: { type: 'seed', url: null, label: 'Demo decision log' },
  },
  {
    id: 'seed-postgres-billing',
    title: 'Keep the billing ledger on Postgres, not DynamoDB',
    summary:
      'The billing ledger stays on Postgres. DynamoDB was rejected because reconciliation queries are relational and the ledger needs cross-row transactions.',
    rationale: 'Moving the ledger would have forced a second source of truth for invoices and refunds.',
    status: 'accepted',
    decidedBy: { accountId: null, displayName: 'Jonah Adeyemi' },
    decidedAt: '2024-11-02T15:00:00.000Z',
    projectKey: null,
    source: { type: 'seed', url: null, label: 'Demo decision log' },
  },
  {
    id: 'seed-launchdarkly',
    title: 'Use LaunchDarkly for feature flags',
    summary:
      'Feature flags go through LaunchDarkly. A homemade flag table was rejected after a stale row shipped a half-built payment form.',
    rationale: 'The incident was an audit problem, not a library problem. We needed kill switches with an owner.',
    status: 'accepted',
    decidedBy: { accountId: null, displayName: 'Elena Vogt' },
    decidedAt: '2025-01-20T18:30:00.000Z',
    projectKey: null,
    source: { type: 'seed', url: null, label: 'Demo decision log' },
  },
  {
    id: 'seed-trunk',
    title: 'Trunk-based development, no long-lived release branches',
    summary:
      'We ship from trunk. Release branches lived too long, and cherry-picks were how the same bug reached production twice.',
    rationale: 'Hotfixes now land on trunk and deploy forward. Release branches are cut only for an active incident.',
    status: 'accepted',
    decidedBy: { accountId: null, displayName: 'Sam Okonkwo' },
    decidedAt: '2023-06-01T12:00:00.000Z',
    projectKey: null,
    source: { type: 'seed', url: null, label: 'Demo decision log' },
  },
  {
    id: 'seed-rest-api',
    title: 'Public API stays REST until the 2026 review',
    summary:
      'The public API remains REST. GraphQL is allowed inside the admin console only. The public contract is reviewed again in Q3 2026.',
    rationale: 'Customers already generate clients from the OpenAPI spec. A second public contract was not worth the support load.',
    status: 'accepted',
    decidedBy: { accountId: null, displayName: 'Mina Cho' },
    decidedAt: '2025-06-18T09:00:00.000Z',
    projectKey: null,
    source: { type: 'seed', url: null, label: 'Demo decision log' },
  },
  {
    id: 'seed-no-microfrontends',
    title: 'Do not adopt micro-frontends',
    summary:
      'The web client stays one frontend. Micro-frontends were rejected for a team of this size. The boundary we need is a package, not a separate deployable.',
    rationale: 'Independent deploys sounded useful and then cost a quarter of platform time on shared UI contracts.',
    status: 'accepted',
    decidedBy: { accountId: null, displayName: 'Elena Vogt' },
    decidedAt: '2024-08-09T11:00:00.000Z',
    projectKey: null,
    source: { type: 'seed', url: null, label: 'Demo decision log' },
  },
  {
    id: 'seed-oncall',
    title: 'Follow-the-sun on-call, with PagerDuty as primary',
    summary:
      'On-call is follow-the-sun across Sydney, Berlin, and Austin. PagerDuty is the paging tool. Opsgenie was not renewed.',
    rationale: 'Two paging tools meant pages were acknowledged in the wrong place during the March outage.',
    status: 'accepted',
    decidedBy: { accountId: null, displayName: 'Sam Okonkwo' },
    decidedAt: '2025-02-11T20:00:00.000Z',
    projectKey: null,
    source: { type: 'seed', url: null, label: 'Demo decision log' },
  },
  {
    id: 'seed-sqs-proposed',
    title: 'Proposed: evaluate SQS for notification fan-out',
    summary:
      'Notification fan-out may move to SQS. This is a proposal, not an accepted decision, until the March load test is written up.',
    rationale: 'The current in-process fan-out drops messages when a worker restarts mid-batch.',
    status: 'proposed',
    decidedBy: { accountId: null, displayName: 'Priya Shah' },
    decidedAt: '2025-09-03T14:00:00.000Z',
    projectKey: null,
    source: { type: 'seed', url: null, label: 'Demo decision log' },
  },
];

export function seedDecisions() {
  return SEED.map((decision) => ({
    ...decision,
    decidedBy: { ...decision.decidedBy },
    source: { ...decision.source },
    tags: undefined,
  }));
}
