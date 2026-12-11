import { commentsToDecisions } from './markers.js';
import { absoluteUrl, adfToText, stripHtml, tokenize } from './text.js';

export function parseJiraComment(comment) {
  if (!comment) return null;
  return {
    id: comment.id != null ? String(comment.id) : null,
    text: typeof comment.body === 'string' ? comment.body : adfToText(comment.body),
    created: comment.created || null,
    author: {
      accountId: comment.author?.accountId || null,
      displayName: comment.author?.displayName || 'Unknown',
    },
  };
}

export function parseJiraIssue(issue) {
  const fields = issue?.fields || {};
  const rawComments = fields.comment?.comments || [];
  return {
    key: issue?.key || null,
    id: issue?.id != null ? String(issue.id) : null,
    summary: fields.summary || '',
    description: adfToText(fields.description),
    labels: fields.labels || [],
    projectKey: fields.project?.key || null,
    comments: rawComments.map(parseJiraComment).filter(Boolean),
  };
}

export function parseCommentPage(payload) {
  return (payload?.comments || []).map(parseJiraComment).filter(Boolean);
}

export function parseSearchIssues(payload) {
  const issues = payload?.issues || payload?.values || [];
  return issues.map(parseJiraIssue);
}

function cleanTitle(title) {
  return String(title || '')
    .replace(/^ADR[-\s]?\d+\s*[:\-—]\s*/i, '')
    .trim();
}

export function parseConfluenceSearch(payload) {
  return (payload?.results || []).map((result) => ({
    id: result.content?.id || result.id || null,
    title: cleanTitle(result.content?.title || result.title || ''),
    excerpt: stripHtml(result.excerpt || ''),
    url: result.url || result.content?._links?.webui || '',
    updatedAt: result.lastModified || null,
  }));
}

function accountIdFromAri(ari) {
  if (!ari) return null;
  const match = String(ari).match(/\/([^/]+)$/);
  return match ? match[1] : String(ari);
}

export function parseTeamworkGraphComments(payload) {
  const edges = payload?.data?.jiraWorkItemComments?.edges || [];
  return edges
    .map((edge) => edge?.node)
    .filter((node) => node && !node.deleted)
    .map((node) => ({
      id: node.id != null ? String(node.id) : null,
      text: node.content || '',
      content: node.content || '',
      created: node.createdAt || null,
      createdAt: node.createdAt || null,
      webUrl: node.webUrl || null,
      deleted: false,
      via: 'teamwork-graph',
      author: {
        accountId: accountIdFromAri(node.author?.id),
        displayName: node.author?.name || 'Unknown',
        name: node.author?.name || null,
      },
    }));
}

export function pagesToDecisions(pages, siteUrl) {
  return (pages || [])
    .filter((page) => page?.title)
    .map((page) => ({
      id: `page_${String(page.id || 'page').replace(/[^\w:-]/g, '').slice(0, 48)}`,
      title: page.title,
      summary: page.excerpt || page.title,
      rationale: '',
      status: 'accepted',
      decidedBy: { accountId: null, displayName: 'Confluence' },
      decidedAt: page.updatedAt || null,
      projectKey: null,
      tags: tokenize(`${page.title} ${page.excerpt || ''}`).slice(0, 12),
      source: {
        type: 'confluence-page',
        url: absoluteUrl(siteUrl, page.url),
        pageId: page.id != null ? String(page.id) : null,
        label: 'Confluence page',
      },
    }));
}

export function decisionsFromSearchIssues(issues, siteUrl) {
  const decisions = [];
  for (const issue of issues || []) {
    const parsed = commentsToDecisions(issue.comments || [], {
      issueKey: issue.key,
      issueId: issue.id,
      projectKey: issue.projectKey,
      siteUrl,
    });
    if (parsed.length) {
      decisions.push(...parsed);
      continue;
    }
    const labels = (issue.labels || []).map((label) => String(label).toLowerCase());
    if (!labels.includes('decision') || !issue.summary) continue;
    decisions.push({
      id: `issue_${String(issue.key || issue.id || 'issue').replace(/[^\w:-]/g, '')}`,
      title: issue.summary,
      summary: issue.description || issue.summary,
      rationale: '',
      status: 'accepted',
      decidedBy: { accountId: null, displayName: 'Jira' },
      decidedAt: null,
      projectKey: issue.projectKey || null,
      tags: tokenize(`${issue.summary} ${issue.description || ''}`).slice(0, 12),
      source: {
        type: 'jira-comment',
        url: siteUrl && issue.key ? `${String(siteUrl).replace(/\/$/, '')}/browse/${issue.key}` : null,
        issueKey: issue.key || null,
        issueId: issue.id || null,
        label: 'Jira issue labelled decision',
      },
    });
  }
  return decisions;
}
