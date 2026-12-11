import { cleanText, tokenize } from './text.js';

const STATUSES = new Set(['accepted', 'proposed', 'superseded']);

export function createId(prefix = 'dec') {
  return `${prefix}_${crypto.randomUUID()}`;
}

export function formatDate(iso) {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return '';
  return new Date(time).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function sourceLabel(source = {}) {
  const labels = {
    'jira-comment': 'Jira comment',
    'confluence-page': 'Confluence page',
    'confluence-macro': 'Confluence decision record',
    seed: 'Demo decision log',
    manual: 'Decision log',
  };
  const base = source.label || labels[source.type] || 'Decision log';
  if (source.via === 'teamwork-graph') return `${base} · Teamwork Graph`;
  return base;
}

export function coerceStatus(value) {
  const raw = typeof value === 'object' && value ? value.value : value;
  const status = String(raw || 'accepted').toLowerCase();
  return STATUSES.has(status) ? status : 'accepted';
}

export function decisionFromInput(input = {}, actor = {}) {
  const title = cleanText(input.title, 180);
  const summary = cleanText(input.summary, 1500);
  if (title.length < 3 || summary.length < 3) {
    throw new Error('A decision needs a title and a summary of what was decided.');
  }
  const id = input.id && /^[a-zA-Z0-9_:-]{1,80}$/.test(input.id) ? input.id : createId();
  return {
    id,
    title,
    summary,
    rationale: cleanText(input.rationale, 2000),
    status: coerceStatus(input.status),
    decidedBy: {
      accountId: actor.accountId || null,
      displayName: cleanText(input.decidedByName, 80) || actor.displayName || 'A teammate',
    },
    decidedAt: input.decidedAt || new Date().toISOString(),
    projectKey: cleanText(input.projectKey, 20).toUpperCase() || null,
    tags: tokenize(`${title} ${summary}`).slice(0, 12),
    source: {
      type: input.sourceType || 'manual',
      url: cleanText(input.sourceUrl, 500) || null,
      issueKey: cleanText(input.issueKey, 30) || null,
      issueId: input.issueId ? String(input.issueId) : null,
      pageId: input.pageId ? String(input.pageId) : null,
      commentId: input.commentId ? String(input.commentId) : null,
      contentId: input.contentId ? String(input.contentId) : null,
      via: input.via || null,
      label: input.sourceLabel || null,
    },
  };
}

export function publicMatch(match) {
  const decision = match.decision;
  return {
    id: decision.id,
    title: decision.title,
    summary: decision.summary,
    rationale: decision.rationale || '',
    status: decision.status,
    supersededBy: decision.supersededBy || null,
    decidedBy: decision.decidedBy?.displayName || 'Unknown',
    decidedAt: decision.decidedAt,
    projectKey: decision.projectKey,
    confidence: match.confidence,
    confidenceLabel: match.label,
    matchedTerms: match.matchedTerms,
    reasons: match.reasons,
    source: {
      type: decision.source?.type || 'manual',
      label: sourceLabel(decision.source),
      url: decision.source?.url || null,
      issueKey: decision.source?.issueKey || null,
    },
  };
}

export function markSuperseded(decision, replacement = {}, actor = {}) {
  if (!decision?.id || !decision?.title) {
    throw new Error('Cannot supersede a decision without an id and title.');
  }
  const byTitle = cleanText(replacement.supersededByTitle || replacement.title, 180) || null;
  const byId = cleanText(replacement.supersededById || replacement.id, 80) || null;
  const reason = cleanText(replacement.reason, 500) || null;
  const at = replacement.at || new Date().toISOString();
  const by = cleanText(replacement.byName, 80) || actor.displayName || 'A teammate';
  return {
    ...decision,
    status: 'superseded',
    supersededBy: {
      id: byId,
      title: byTitle,
      reason,
      at,
      by,
    },
  };
}

export function slug(value) {
  const tokens = tokenize(value).slice(0, 6);
  return tokens.join('-').slice(0, 48) || 'decision';
}
