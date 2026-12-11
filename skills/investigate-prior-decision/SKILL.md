---
name: investigate-prior-decision
description: Check whether the team already decided a technical question, then record a new decision when the user states one.
allowed-tools: find-related-decisions record-decision supersede-decision
---

# Investigate a prior decision

Use this skill when a teammate asks "have we decided this before?", reopens a technical choice, supersedes an old decision, or asks to remember a decision.

## Find what was already decided

1. Call `find-related-decisions` with the user's question as `query`. Include `issueKey` when the conversation is about a specific Jira issue.
2. Read `matches` before answering. Each match has a title, summary, who decided it, when, a confidence label, and a source.
3. Prefer an accepted decision over a proposed or superseded one. If the strongest match is superseded, say the earlier decision was replaced and quote that record.
4. If `matches` is empty, say no earlier decision was found. Do not fill the gap with a guess.
5. If a source entry has status `fallback` or `error`, mention that the answer used the decision log and Jira or Confluence search rather than Teamwork Graph.

## Record a decision

Call `record-decision` only when the user is stating a decision to keep, not when they are merely asking.

- `title` is the choice in one line.
- `summary` is what was decided, including the option that was rejected when they named one.
- `rationale` is why, when they gave a reason.
- `supersedesId` is the ID of an earlier decision when this new one replaces it.
- Set `postToIssue` to true only if they asked for a comment on the issue.

After recording, repeat the title, the summary, and who it was stored under.

## Supersede an old decision

Call `supersede-decision` when the user says an earlier decision is outdated or replaced without recording a brand-new one (or pass `supersedesId` to `record-decision` when replacing it in one step).

- Pass `id` (preferred) or `title` of the old decision.
- Pass `supersededByTitle` and `reason` when the user named what replaced it.
