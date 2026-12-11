import { detectDebate } from '../lib/debate.js';
import { llmStatus } from '../lib/llm.js';
import { commentsToDecisions } from '../lib/markers.js';
import { decisionsFromSearchIssues, pagesToDecisions } from '../lib/normalize.js';
import { dedupeDecisions, mergeCommentLists, splitFindings } from '../lib/pipeline.js';
import { buildCql, buildJql } from '../lib/queries.js';
import { adfToText, errorMessage, projectKeyFromIssue, searchTerms } from '../lib/text.js';
import { seedDecisions } from '../data/seedDecisions.js';
import {
  fetchComments,
  fetchIssue,
  fetchTeamworkGraphComments,
  getSiteUrl,
  searchIssues,
  searchPages,
} from '../sources/productApi.js';
import { listStoredDecisions, upsertDecision } from '../storage/decisionStore.js';

function source(id, status, detail) {
  return { id, status, detail };
}

function asText(value) {
  if (value == null || value === '') return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') return adfToText(value);
  return String(value);
}

export async function investigate(input = {}) {
  const client = input.client;
  const sources = [];
  let summary = asText(input.summary);
  let description = asText(input.description);
  let issueId = input.issueId ? String(input.issueId) : null;
  let projectKey = input.projectKey || null;
  let siteUrl = input.siteUrl || null;
  let restComments = [];

  if (!siteUrl && client) {
    try {
      siteUrl = await getSiteUrl(client);
    } catch (error) {
      sources.push(source('site', 'error', errorMessage(error)));
    }
  }

  if (input.issueKey && client && !summary) {
    try {
      const issue = await fetchIssue(client, input.issueKey);
      summary = issue.summary;
      description = issue.description;
      issueId = issue.id || issueId;
      projectKey = projectKey || issue.projectKey;
      if (!input.badge) restComments = issue.comments || [];
      sources.push(source('jira-issue', 'ok', `Read ${input.issueKey}`));
    } catch (error) {
      sources.push(source('jira-issue', 'error', errorMessage(error)));
    }
  } else if (input.issueKey && client && !input.badge) {
    try {
      restComments = await fetchComments(client, input.issueKey);
      sources.push(source('jira-comments', 'ok', `${restComments.length} comments on ${input.issueKey}`));
    } catch (error) {
      sources.push(source('jira-comments', 'error', errorMessage(error)));
    }
  }

  let graphComments = [];
  if (input.badge) {
    sources.push(source('teamwork-graph', 'skipped', 'The issue badge checks the decision log against the summary.'));
  } else if (input.asApp) {
    sources.push(
      source(
        'teamwork-graph',
        'skipped',
        'This ran as the app. Teamwork Graph only accepts user calls, so comments came from the Jira REST API.',
      ),
    );
  } else if (input.issueKey && issueId && input.cloudId) {
    try {
      graphComments = await fetchTeamworkGraphComments(input.cloudId, issueId);
      sources.push(
        source('teamwork-graph', 'ok', `${graphComments.length} comments from jiraWorkItemComments`),
      );
    } catch (error) {
      sources.push(
        source(
          'teamwork-graph',
          'fallback',
          `Teamwork Graph was not usable (${errorMessage(error)}). Comment text fell back to the Jira REST API.`,
        ),
      );
    }
  } else if (!input.issueKey) {
    sources.push(source('teamwork-graph', 'skipped', 'No Jira work item was in context, so the curated comment query was not run.'));
  } else {
    sources.push(source('teamwork-graph', 'skipped', 'The work item id or cloud id was missing, so the curated query was not run.'));
  }

  const query = [input.query, summary, description].filter(Boolean).join('\n').slice(0, 4000);
  const terms = searchTerms(query);
  const harvested = commentsToDecisions(mergeCommentLists(restComments, graphComments), {
    issueKey: input.issueKey,
    issueId,
    projectKey,
    siteUrl,
  });

  if (!input.badge && client && terms.length) {
    try {
      const jql = buildJql(terms);
      if (jql) {
        const issues = await searchIssues(client, jql);
        const others = issues.filter((issue) => issue.key !== input.issueKey);
        harvested.push(...decisionsFromSearchIssues(others, siteUrl));
        sources.push(source('jira-search', 'ok', `Searched Jira for ${terms.join(', ')}`));
      }
    } catch (error) {
      sources.push(source('jira-search', 'error', errorMessage(error)));
    }

    try {
      const cql = buildCql(terms);
      if (cql) {
        const pages = await searchPages(client, cql);
        harvested.push(...pagesToDecisions(pages, siteUrl));
        sources.push(source('confluence-search', 'ok', `${pages.length} Confluence pages`));
      }
    } catch (error) {
      sources.push(
        source(
          'confluence-search',
          'fallback',
          `Confluence search failed (${errorMessage(error)}). Connect Confluence if this install has not been connected yet. The decision log is unaffected.`,
        ),
      );
    }
  }

  let stored = [];
  try {
    stored = input.storedDecisions || (await listStoredDecisions());
    sources.push(source('decision-log', 'ok', `${stored.length} decisions in Forge storage`));
  } catch (error) {
    sources.push(source('decision-log', 'error', errorMessage(error)));
  }

  const decisions = dedupeDecisions([...stored, ...harvested]);
  const findings = splitFindings({
    decisions,
    query,
    issueKey: input.issueKey || null,
    projectKey: projectKey || projectKeyFromIssue(input.issueKey),
    now: input.now,
    limit: input.limit || 5,
  });

  return {
    query,
    debate: detectDebate(`${summary}\n${description}\n${input.query || ''}`),
    issue: input.issueKey ? { key: input.issueKey, id: issueId, summary, projectKey } : null,
    related: findings.related,
    capturedHere: findings.capturedHere,
    sources,
    llm: llmStatus(),
  };
}

export async function loadDemoDecisions() {
  const saved = [];
  for (const decision of seedDecisions()) {
    saved.push(await upsertDecision(decision));
  }
  return saved;
}
