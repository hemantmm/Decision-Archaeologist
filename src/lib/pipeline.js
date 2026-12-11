import { rankDecisions } from './rank.js';
import { normalizeTitle } from './text.js';

const SOURCE_RANK = {
  manual: 5,
  'confluence-macro': 4,
  seed: 3,
  'confluence-page': 2,
  'jira-comment': 2,
};

function preferRecord(left, right) {
  return (SOURCE_RANK[left.source?.type] || 0) >= (SOURCE_RANK[right.source?.type] || 0) ? left : right;
}

function namedPerson(decision) {
  const name = decision.decidedBy?.displayName;
  return name && !['Unknown', 'Confluence', 'A teammate'].includes(name);
}

function mergePair(left, right) {
  const primary = preferRecord(left, right);
  const secondary = primary === left ? right : left;
  const decidedBy = namedPerson(primary)
    ? primary.decidedBy
    : namedPerson(secondary)
      ? secondary.decidedBy
      : primary.decidedBy;
  const summary =
    primary.summary && primary.summary !== primary.title ? primary.summary : secondary.summary || primary.summary;
  return {
    ...primary,
    summary,
    rationale: primary.rationale || secondary.rationale || '',
    status: primary.status || secondary.status || 'accepted',
    supersededBy: primary.supersededBy || secondary.supersededBy || null,
    decidedBy,
    decidedAt: primary.decidedAt || secondary.decidedAt,
    projectKey: primary.projectKey || secondary.projectKey || null,
    source: {
      ...primary.source,
      url: primary.source?.url || secondary.source?.url || null,
      via: primary.source?.via || secondary.source?.via || null,
      issueKey: primary.source?.issueKey || secondary.source?.issueKey || null,
      pageId: primary.source?.pageId || secondary.source?.pageId || null,
    },
  };
}

export function dedupeDecisions(decisions) {
  const byKey = new Map();
  for (const decision of decisions || []) {
    if (!decision?.title) continue;
    const titleKey = normalizeTitle(decision.title);
    const key = titleKey || decision.id;
    const current = byKey.get(key);
    byKey.set(key, current ? mergePair(current, decision) : decision);
  }
  return [...byKey.values()];
}

export function splitFindings({ decisions, query, issueKey, projectKey, now, limit }) {
  const relatedPool = (decisions || []).filter((decision) => !issueKey || decision.source?.issueKey !== issueKey);
  const capturedHere = (decisions || []).filter((decision) => issueKey && decision.source?.issueKey === issueKey);
  return {
    related: rankDecisions(query, relatedPool, { projectKey, now, limit }),
    capturedHere,
  };
}

export function mergeCommentLists(restComments = [], graphComments = []) {
  const merged = restComments.map((comment) => ({ ...comment, via: comment.via || 'jira-rest' }));
  for (const graphComment of graphComments) {
    const key = normalizeTitle(graphComment.text || graphComment.content || '').slice(0, 80);
    const index = key
      ? merged.findIndex((comment) => normalizeTitle(comment.text || '').slice(0, 80) === key)
      : -1;
    if (index >= 0) {
      const current = merged[index];
      const restName = current.author?.displayName;
      merged[index] = {
        ...current,
        webUrl: graphComment.webUrl || current.webUrl || null,
        via: 'teamwork-graph',
        author: {
          accountId: current.author?.accountId || graphComment.author?.accountId || null,
          displayName:
            restName && restName !== 'Unknown' ? restName : graphComment.author?.displayName || restName || 'Unknown',
        },
      };
    } else {
      merged.push({ ...graphComment, via: 'teamwork-graph' });
    }
  }
  return merged;
}
