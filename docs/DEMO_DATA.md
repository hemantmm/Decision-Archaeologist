# Demo data on a fresh site

The in-app **Load demo decisions** button writes eight decisions into Forge storage. That is enough for the issue panel, the project log, and the Rovo agent. Do that first. The pages and comments below are optional, and they are what make **Open the source** a real link.

## 1. Load the seed

On any Jira issue, open **Decision Archaeologist** or the project **Decision log**, and choose **Load demo decisions**.

The set includes:

| Decision | Decided by | When | Status |
| --- | --- | --- | --- |
| Use Redis for session storage, not Memcached | Priya Shah | 14 Mar 2024 | accepted |
| Keep the billing ledger on Postgres, not DynamoDB | Jonah Adeyemi | 2 Nov 2024 | accepted |
| Use LaunchDarkly for feature flags | Elena Vogt | 20 Jan 2025 | accepted |
| Trunk-based development, no long-lived release branches | Sam Okonkwo | 1 Jun 2023 | accepted |
| Public API stays REST until the 2026 review | Mina Cho | 18 Jun 2025 | accepted |
| Do not adopt micro-frontends | Elena Vogt | 9 Aug 2024 | accepted |
| Follow-the-sun on-call, with PagerDuty as primary | Sam Okonkwo | 11 Feb 2025 | accepted |
| Proposed: evaluate SQS for notification fan-out | Priya Shah | 3 Sep 2025 | proposed |

Loading again updates those same records. They are site-wide, not tied to one project.

## 2. The issue that should match Redis

Create a Jira issue:

- Summary: `Why don't we use Redis for the new rate limiter?`
- Description: `Memcached kept dropping sessions.`

Open it. The top match should be the Redis decision at high confidence. A billing issue should not outrank it.

A second issue for the agent and the watch:

- Summary: `Should we switch the billing service to DynamoDB?`

That should rank the Postgres ledger decision first.

## 3. Optional Confluence page

Create a page, add the label `decision`, and publish:

- Title: `ADR-014: Use Redis for session storage, not Memcached`
- Body: `Session data and rate-limit counters live in Redis. Memcached eviction was unpredictable for our key pattern, and we did not want a second cache.`

Refresh the Redis issue. The card should gain **Open the source**, because the page title and the stored decision are the same decision. The person's name stays Priya Shah.

You can also insert the **Decision record** macro (`/decision record`) instead of relying on search. Publishing the macro writes the log directly.

## 4. Optional Jira comment

On an older issue, add this comment:

```
DECISION: Keep the billing ledger on Postgres, not DynamoDB
The billing ledger stays on Postgres. DynamoDB was rejected because reconciliation queries are relational.
Rationale: Invoices and refunds need one transactional store.
```

If search does not return comment text, add the label `decision` to that issue as well. The harvester treats a labelled issue's summary as a decision.

## 5. Watch, only when you want the comment shot

Turn on **Comment when a debate reopens** on the panel. Edit an issue summary to the DynamoDB question. One comment should appear. Editing the assignee should not add another. Turn the toggle off when you are done. It is off for a new install.
