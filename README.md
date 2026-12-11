# Decision Archaeologist

Teams keep re-arguing choices they already made. Decision Archaeologist watches a Jira issue for that kind of debate, finds the earlier decision, and shows what was decided, who decided it, when, and the Confluence page or Jira comment where it happened.

It is an Atlassian Forge app for software teams: a Jira issue panel, an issue context section, a project decision log, a Confluence decision-record macro, and a Rovo agent whose actions other agents can call.

## What you can do with it

- Open a Jira issue that reopens an old argument, such as "why don't we use Redis here?", and see the earlier decision with a confidence label and a source link.
- Mark the issue as a decision, or click **Supersede with new decision** on an older match to record its replacement and mark the old record `superseded`. Both write to the decision log and post a `DECISION:` comment.
- Record a decision from a Confluence page with the Decision record macro.
- Manage and filter the full log on the **Decision log** project page, including marking stale entries superseded.
- Ask the Decision Archaeologist Rovo agent "have we decided this before?" or invoke the `Decision tools` MCP server (`rovo:mcp`).
- Turn on a site-wide watch so a new or updated issue that reopens a settled decision gets one comment. It is off until you turn it on, and it will not repeat the same note.

## Architecture

```
Jira issue panel / context / project page     Confluence macro
        |                                              |
        v                                              v
                 Forge resolver  (src/index.js)
                          |
          +---------------+---------------+
          |               |               |
     Decision log    Live sources     Ranker
     Forge KVS       Jira REST        deterministic,
                     Confluence CQL   no model call
                     Teamwork Graph
                     jiraWorkItemComments
                          |
                          v
              Rovo agent + actions + skill + MCP tools
```

Matching lives in `src/lib/rank.js`. It tokenizes the issue or question, scores each decision by shared words (title words count more), how unusual those words are in the log, project, status, and age, and returns a confidence from 0 to 0.99. Accepted decisions rank above proposed and superseded ones. The same title from the log and from a Confluence page collapses into one card, keeping the person's name and the page link.

The panel always has a result even when a live source fails. Each response includes a source line: `ok`, `fallback`, `skipped`, or `error`.

### Teamwork Graph, and the REST fallback

The app consumes Teamwork Graph where a curated query fits. From a user invocation it calls `jiraWorkItemComments` (`api.asUser().requestTeamworkGraph`) for the open work item, with the work item ARI `ari:cloud:jira:{cloudId}:issue/{issueId}`. That returns comment text, author, time, and `webUrl`. The scope is `read:graph:issue-comment:jira`, plus `read:graph:issue:jira`, `read:graph:page:confluence`, and `read:graph:user:atlassian`.

Teamwork Graph does not offer a curated keyword search across historical decisions, and new apps cannot send raw Cypher. Related decisions elsewhere in the site come from:

- the Forge decision log
- Jira issue search (`POST /rest/api/3/search/jql`) for comments marked `DECISION:` and issues labelled `decision`
- Confluence CQL for pages labelled `decision` or `adr`, or titled Decision / ADR

If the graph call fails, the comment text falls back to `GET /rest/api/3/issue/{key}/comment`. The panel says so. Event-triggered comments run as the app, and Teamwork Graph only accepts user calls, so that path uses Jira REST on purpose.

### Rovo, and why there is no Forge LLM call

The agent reasons in Rovo. The panel and the trigger use the deterministic ranker so a demo does not depend on a model and does not spend Forge LLM credits. `@forge/llm` is not installed. `ENABLE_FORGE_LLM=true` is checked in `src/lib/llm.js` and still does not call a paid API.

Forge names the reusable action module `action`. That is the Rovo action other agents invoke. This app exposes four:

| Action | Verb | What it does |
| --- | --- | --- |
| `find-related-decisions` | GET | Match a question or the current issue against earlier decisions |
| `list-decisions` | GET | List the decision log |
| `record-decision` | CREATE | Store a decision (optionally superseding an earlier one). Comments on the issue only when `postToIssue` is true |
| `supersede-decision` | UPDATE | Mark an earlier decision as superseded and optionally link its replacement |

They are wired to the Decision Archaeologist agent, to the `investigate-prior-decision` skill, and to a `rovo:mcp` module named Decision tools so another agent or MCP client in Rovo Studio can call them.

### Where decisions come from

- **Decision log.** Forge KVS. Keys are `decision:{id}` plus an `index:decisions` list.
- **Jira comments** whose first line is `DECISION: ...` or `[decision]: ...`, with an optional `Rationale:` line.
- **Jira issues** labelled `decision`.
- **Confluence pages** found by the CQL above.
- **Confluence macro** "Decision record", which upserts one log entry per page and title.
- **Demo seed** loaded from the panel or the project page. The data is `src/data/seedDecisions.js`.

## Prerequisites

- Node.js 20 or newer
- A Forge developer account and the Forge CLI (`npm install` in this repo installs CLI 15.1.0 locally; a global `npm i -g @forge/cli` is fine too)
- An Atlassian developer site with Jira and Confluence on the same site
- Rovo available on that site, so the agent appears in Chat

Jira is the required product. Confluence is optional in the manifest, but connect it or page search will show a fallback and the macro will not be installed.

## Set up and deploy

```bash
npm install
npm test
npx forge login
npx forge register
```

If you fork or clone this repository to deploy your own copy, delete the `id:` line under `app:` in `manifest.yml` and run `npx forge register` to bind it to your own Atlassian app ID. (Do not re-run `forge register` on an already-registered app you plan to keep installed on your site.)

```bash
npx forge lint
npx forge deploy
npx forge install
```

`forge install` asks for the site and the product. Install into Jira first and accept the scopes. Then connect Confluence. If the first install only offered Jira, run `forge install` again and choose Confluence on the same site. Upgrades after a scope change are `npx forge install --upgrade`.

Developer-site installs from the CLI are enough for you to try the app. Judges need a sharing link, which is a separate step below.

### Try the demo

1. Open any Jira issue. In the right-hand column, open **Decisions / Earlier decisions**, or scroll to the **Decision Archaeologist** issue panel.
2. Choose **Load demo decisions**.
3. Create an issue titled `Why don't we use Redis for the new rate limiter?` and describe it as `Memcached kept dropping sessions.`
4. Open that issue. The context section and the panel lead with **Use Redis for session storage, not Memcached**, decided by Priya Shah on 14 Mar 2024, at high confidence.
5. Click **Supersede with new decision** on a matched card to record a replacement and mark the older entry `superseded`.
6. Open the project tab **Decision log** to filter the full set, record another decision, mark entries superseded, or remove one.

The exact pages and comments that exercise live search are in [docs/DEMO_DATA.md](docs/DEMO_DATA.md).

The watch toggle is on the panel and the project page. Leave it off until you want the comment demo. When it is on, editing an issue whose summary reopens a settled decision posts one note. Assignee-only edits are ignored, the app ignores its own comments, and the same decision is not posted twice.

### Create the installation link

Sharing requires a production deploy, and the app must not have licensing enabled. This manifest does not.

1. `npx forge deploy -e production`
2. Open the [developer console](https://developer.atlassian.com/console/myapps/), select the app, and open **Distribution**.
3. Under Distribution controls, choose **Edit**, then **Sharing** (use **Sharing within organization** only if every judge is in your organization).
4. Fill in the app details. When asked which products the installer needs, select **Jira** and **Confluence**.
5. Save, copy the installation link, and paste it into `docs/SUBMISSION.md` and the Devpost form.

The official steps are [Distribute your apps](https://developer.atlassian.com/platform/forge/distribute-your-apps/). Judges install from that link as site admins, into Jira, and then connect Confluence.

## Tests

```bash
npm test
```

`node --test` runs 22 tests covering the ranker, comment markers, debate detection, JQL/CQL quoting, dedupe, Teamwork Graph comment merging, ADF comments, decision superseding, the LLM flag, and a full schema check of `manifest.yml` through `@forge/manifest`.

`npx forge lint` requires an authenticated Forge CLI session (`npx forge login`) linked to the app's owning developer account. Before logging in, `npm test` already validates `manifest.yml` against `@forge/manifest`.

## Privacy

Decision Archaeologist runs inside Atlassian Forge (`Runs on Atlassian`) with no external backend, third-party analytics, or paid Forge LLM API calls:

- **Stored data:** Decisions saved in Forge KVS (`storage:app`) store the decision title, summary, rationale, status, timestamp, source link, and author reference (`accountId` and `displayName`) so teams can trace who made each decision.
- **Read access:** When invoked by a user, the app reads Jira work item details/comments, Confluence search results, and Teamwork Graph `jiraWorkItemComments` within your Atlassian site using granted Forge scopes.
- **Retention & deletion:** Entries remain in the site's Forge KVS until removed from the **Decision log** project page or until the app is uninstalled.

## Terms

Provided as-is under the [MIT License](LICENSE). Use within Atlassian Jira and Confluence is governed by your Atlassian site terms and Forge app permissions.

## Layout

| Path | Role |
| --- | --- |
| `manifest.yml` | Modules, scopes, runtime |
| `src/index.js` | Resolver, Rovo action handlers, issue trigger, context badge |
| `src/lib/rank.js` | Matching and confidence |
| `src/services/investigate.js` | Log + Jira + Confluence + Teamwork Graph |
| `src/frontend/` | UI Kit issue panel, issue context, project page, Confluence macro |
| `skills/investigate-prior-decision/SKILL.md` | Rovo skill |
| `resources/prompts/agent-prompt.txt` | Agent prompt |
| `docs/SUBMISSION.md` | Devpost copy |
| `docs/DEMO_VIDEO.md` | Shot list, under five minutes |
| `docs/DEMO_DATA.md` | Pages and comments to create on a fresh site |

## Troubleshooting

- **The panel button is missing.** Issue panels are shown to people who can edit the issue. The **Decisions** block on the right is the issue context module and does not need that button.
- **Confluence search says fallback.** Connect Confluence on the same site (`forge install` again, choose Confluence). The log and Jira search still work.
- **Teamwork Graph says fallback.** Confirm the graph scopes were granted by an org admin, then `forge install --upgrade` if you deployed a new scope. The curated query only reads comments on the open work item. Older comments outside the duration the API accepts are still read from Jira REST.
- **The agent is not in Chat.** Rovo has to be on for the site, and the app has to be deployed after the `rovo:agent` module was added. Start a new chat and look for Decision Archaeologist.
- **A scope change did not show up.** Deploy, then `forge install --upgrade`. Graph scope changes are a new consent.
- **Demo decisions from a previous run.** Load demo decisions again. Ids are stable, so this refreshes the same eight records.
