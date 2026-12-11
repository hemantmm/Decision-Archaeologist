# Codegeist 2026 submission

Paste this into the Devpost form. Replace the installation-link and video lines after you create them.

## Name

Decision Archaeologist

## Tagline (Elevator pitch)

Stop re-arguing settled decisions. Surfaces prior Jira & Confluence choices on new issues with a Rovo agent, MCP tools, and Teamwork Graph.

## GitHub repository ("Try it out" link)

`https://github.com/hemantmm/Decision-Archaeologist`

> Note: Devpost's `"Try it out" links` field caps URLs at 255 characters, so put the GitHub repo URL there, put the full Forge installation link in **About the project** (Markdown) and in **Additional info → Installation link**.

## App ID (Developer Console)

`ari:cloud:ecosystem::app/24b9c6a0-afb7-41b3-b126-31d3eaa93c41`

## Category

Apps for Software Teams

Software teams bury decisions in Confluence pages and Jira comments, then open a new issue and have the same argument. Decision Archaeologist puts the earlier decision on the issue: what was chosen, who chose it, when, and the link.

## Installation link

`PASTE THE SHARING LINK FROM THE DEVELOPER CONSOLE`

Create it after `forge deploy -e production`. In the developer console open the app, choose Distribution, Edit, Sharing, select Jira and Confluence, save, and copy the link. Steps are in the README section "Create the installation link".

## Demo video

`PASTE THE PUBLIC YOUTUBE URL`

Script: [DEMO_VIDEO.md](DEMO_VIDEO.md). Keep it under five minutes. No copyrighted music.

## Description

### Inspiration

A platform team can spend a standup re-deciding Redis versus Memcached because the original decision lives in a comment from March, or an ADR nobody linked. The argument feels new. It is not. The missing piece is not another document type. It is a way to notice that this issue is the old argument, and to show the record while people are still on the issue.

### What it does

On a Jira issue, Decision Archaeologist compares the summary and description with a decision log, with Jira comments marked as decisions, and with Confluence decision pages. When something matches, the issue shows a short note: the decision, the person, the date, a confidence label, why it matched, and a link to the source.

You can mark the current issue as a decision, supersede an outdated decision with a replacement, or mark an old decision superseded directly in the log. A Confluence macro records a decision from the page where the team actually wrote it. A project page lists the log. A Rovo agent answers "have we decided this before?" with the same actions. An optional watch, off by default, comments once when a new or updated issue reopens a settled decision.

### How I built it

The app is Forge, UI Kit, and the Forge resolver. Jira contributes an issue panel, an issue context section with a status lozenge, a project page, and a trigger on issue created and updated. Confluence contributes a decision-record macro. The decision log is the Forge key-value store.

Rovo does the conversational reasoning. The panel does not call a model. `src/lib/rank.js` scores overlap on the words that matter, boosts title matches and the same project, and ranks superseded decisions below accepted ones. That keeps the demo stable and avoids Forge LLM charges. `@forge/llm` is not a dependency. A flag exists so turning `ENABLE_FORGE_LLM` on still cannot spend money until someone deliberately adds the package.

The agent is a `rovo:agent` module. Its tools are `action` modules (`find-related-decisions`, `list-decisions`, `record-decision`, `supersede-decision`). Forge's name for a Rovo action is `action`. The same actions are attached to a `rovo:skill` and published through `rovo:mcp` so another agent in Rovo Studio or an MCP client can call them.

Teamwork Graph is called with the curated query `jiraWorkItemComments`, as the current user, for the open work item. There is no curated query that keyword-searches historical decisions across a site, and new apps cannot send raw Cypher. Cross-issue and Confluence discovery uses Jira search and Confluence CQL. If the graph call fails, comment text comes from the Jira REST API and the panel says which path ran. The trigger runs as the app, and Teamwork Graph does not allow app calls, so that path uses REST on purpose.

### Challenges

The useful question is "has anyone decided this before?", which is a search across pages and old issues. Teamwork Graph's curated queries are traversals from an object you already have, not a search index. Using the graph for the comments on the work item in front of the user, and REST search for everything else, is the honest split. Hiding a failed graph call would have made the bonus integration look deeper than it is, so the source line stays on the panel.

A second constraint was noise. A vague word like "cache" should not announce a settled architecture decision. The ranker requires real overlap before it will call a match high confidence, and the automatic comment stays off until someone opts in.

### What's next

Register a persisted Cypher query for decisions linked from a work item's Confluence pages, once that relationship is the one we want to maintain. Submit the app for Marketplace listing after the sharing install is proven on a second site.

## Bonus prizes

### Best Agents

The app includes:

- a `rovo:agent` module, Decision Archaeologist, with conversation starters for "have we decided this before?"
- reusable `action` modules (Forge's Rovo action / rovo:action capability): `find-related-decisions`, `list-decisions`, `record-decision`, and `supersede-decision`
- a `rovo:skill`, `investigate-prior-decision`, that tells an agent to search before it answers, record only when the user states a decision, and mark old decisions superseded when replaced
- a `rovo:mcp` module, Decision tools, so those actions can be invoked by other agents

`record-decision` is `actionVerb: CREATE` and `supersede-decision` is `actionVerb: UPDATE`, so automation will not fire them accidentally as read steps. The two read actions are `GET`, so an automation-invoked agent can look a decision up.

Forge LLMs are not used. Rovo is the reasoning layer.

### Best app with Atlassian MCP

The app exposes an MCP server in `manifest.yml` via the `rovo:mcp` module (`key: decision-tools`, name: `Decision tools`), publishing all four decision actions (`find-related-decisions`, `list-decisions`, `record-decision`, `supersede-decision`) as MCP tools so external MCP clients and Rovo Studio agents can query, record, and supersede team decisions.

### Best apps with Teamwork Graph integration

The app consumes the Teamwork Graph API. It does not ingest external objects, because an app currently cannot both call the API and provide a custom connector.

Consumption:

- Curated query `jiraWorkItemComments` on the open Jira work item
- Scopes `read:graph:issue:jira`, `read:graph:issue-comment:jira`, `read:graph:page:confluence`, `read:graph:user:atlassian`
- Called with `api.asUser().requestTeamworkGraph` from the resolver and the Rovo actions

Fallback, documented in the README and shown in the product: Jira REST comments, Jira issue search, and Confluence CQL. The panel prints `teamwork-graph: ok` or `teamwork-graph: fallback` with the reason. Keyword search across old decisions is not a curated query, so that part is REST by design rather than a failed graph call.

## Technology requirement

The project is a Forge app (`manifest.yml`, `nodejs24.x`) installed into Jira and connectable to Confluence. It uses Forge UI Kit, the Forge resolver, Forge KVS, Jira and Confluence REST, product events, Rovo agent/action/skill/MCP modules, and the Teamwork Graph API. It was written for this hackathon and has not been published before.

## How to judge it

1. Install from the sharing link into Jira and connect Confluence.
2. On any issue, open **Earlier decisions** or the **Decision Archaeologist** panel and choose **Load demo decisions**.
3. Open an issue titled `Why don't we use Redis for the new rate limiter?` (description: `Memcached kept dropping sessions.`). The Redis decision from 14 Mar 2024 should be the top match.
4. Click **Supersede with new decision** on a matched card to record a replacement and mark the old record `superseded`, or open the project **Decision log** tab to filter and manage records.
5. In Rovo Chat, select **Decision Archaeologist** and ask "Have we decided whether billing should move to DynamoDB?"
6. The source list on the panel shows whether Teamwork Graph ran or REST was used.
