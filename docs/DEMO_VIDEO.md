# Demo video

Under five minutes. Public YouTube, no copyrighted music, no third-party logos you do not have rights to use. Film the developer site after the app is installed and Confluence is connected. Load the demo decisions before you start, or do that load on camera in the second shot.

Say the product name and the category out loud in the first ten seconds. Judges scrub.

Total: about 4 minutes 30 seconds.

## 0:00–0:25 The problem

On screen: a Jira issue, title `Why don't we use Redis for the new rate limiter?`, description `Memcached kept dropping sessions.`

Say: software teams re-decide things they already settled. This issue is an old argument. Decision Archaeologist is a Forge app for software teams that finds the earlier decision and puts it on the issue.

## 0:25–1:05 The note on the issue

Open the right-hand **Decisions** section. The lozenge says **Decided**. The card reads **Use Redis for session storage, not Memcached**, Priya Shah, 14 Mar 2024, confidence **high**, and the words that matched.

Open the **Decision Archaeologist** issue panel and show the same top match, then one lower match so the ranking is visible. Point at the source line. If it says `teamwork-graph: ok`, say the comments on this work item came from the Teamwork Graph curated query. If it says `fallback`, say the graph call did not return data on this site and the comment text came from the Jira REST API. Either result is an honest part of the demo.

## 1:05–1:35 Where the decision lives

Open the project tab **Decision log**. Show the Redis record and the Postgres billing record. If you created the Confluence page from [DEMO_DATA.md](DEMO_DATA.md), go back to the issue and show **Open the source** landing on that page. Say the log, the Jira comment, and the Confluence page are the same decision once the titles match.

## 1:35–2:05 Mark a new decision

On a different issue, choose **Mark as decision**. Title: `Keep retries on the worker, not the gateway`. Summary: `The gateway times out at 30 seconds. Retries belong on the worker queue.` Save. Show the posted `DECISION:` comment and the **Captured on this issue** section.

## 2:05–2:35 Confluence macro

Edit a Confluence page, insert **Decision record**, and fill the same Redis decision or a new one. Publish. Show the macro, then the decision log in Jira containing it. Say this is how a page the team already wrote becomes something a later issue can find.

## 2:35–3:25 Rovo agent

Open Rovo Chat, select **Decision Archaeologist**, and use the starter **Have we decided this before?** Ask: `Have we decided whether billing should move to DynamoDB?`

The reply should quote **Keep the billing ledger on Postgres, not DynamoDB**, Jonah Adeyemi, 2 Nov 2024, and not invent a second decision.

Then say: `Record this decision: public API stays REST until the 2026 review. Customers already generate clients from OpenAPI.` Confirm it calls `record-decision` and the log shows the record. Mention that `find-related-decisions`, `list-decisions`, `record-decision`, and `supersede-decision` are reusable actions exposed both to Rovo agents and through the `rovo:mcp` MCP server (`Decision tools`), and that the skill tells the agent to search before it answers.

Do not turn on a Forge LLM. Say the ranking is deterministic and Rovo is doing the language.

## 3:25–4:05 The watch, once

On the panel, turn on **Comment when a debate reopens**. Create or edit an issue so the summary is `Should we switch the billing service to DynamoDB?` Wait for the trigger and show the single Decision Archaeologist comment. Refresh and show it did not comment again. Turn the toggle back off.

## 4:05–4:30 Close

On screen: the Redis issue with the note, and a title card with the name, the category **Apps for Software Teams**, and the three bonus targets: Rovo agent plus reusable actions, Atlassian MCP (`rovo:mcp` Decision tools), and Teamwork Graph with a visible REST fallback.

Say: install from the sharing link, load the demo decisions, and ask the agent if you have decided it before.

## If something fails on camera

- No lozenge yet: you have not loaded demo decisions, or the issue text does not overlap the log. The Redis title above is the one the tests lock.
- Agent missing: Rovo is off for the site, or the production deploy is older than the manifest. The panel still demonstrates the product.
- Graph fallback: leave it in the shot. Say the curated query is `jiraWorkItemComments`, and search across old pages is Jira and Confluence REST because that is not a curated query.
