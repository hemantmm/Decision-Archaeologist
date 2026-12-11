import { noticeToAdf, recordToAdf } from '../lib/commentDoc.js';
import { detectDebate, eventTouchesText } from '../lib/debate.js';
import { decisionFromInput, markSuperseded, publicMatch, slug } from '../lib/format.js';
import { adfToText, cleanText, errorMessage, normalizeTitle, projectKeyFromIssue } from '../lib/text.js';
import { clientFor, fetchIssue, getCurrentUser, getSiteUrl, postComment } from '../sources/productApi.js';
import {
  deleteDecision,
  getStoredDecision,
  getWatch,
  hasNotice,
  listStoredDecisions,
  markNotice,
  setWatch,
  upsertDecision,
} from '../storage/decisionStore.js';
import { investigate, loadDemoDecisions } from './investigate.js';

function issueFromContext(payload = {}, context = {}) {
  const jira = payload.context?.jira || context.extension?.jira || {};
  const extension = context.extension || payload.extension || {};
  const rawKey = payload.issueKey || jira.issueKey || extension.issue?.key || null;
  const issueKey = rawKey && !/^\d+$/.test(String(rawKey)) ? String(rawKey) : null;
  return {
    issueKey,
    issueId: jira.issueId || extension.issue?.id || null,
    projectKey: payload.projectKey || jira.projectKey || extension.project?.key || projectKeyFromIssue(issueKey),
    cloudId: payload.context?.cloudId || payload.cloudId || context.cloudId || null,
    accountId: context.accountId || null,
  };
}

export async function findRelated({ payload = {}, context = {}, asApp = false } = {}) {
  const located = issueFromContext(payload, context);
  const client = clientFor(asApp);
  const result = await investigate({
    client,
    asApp,
    query: cleanText(payload.query, 2000),
    issueKey: located.issueKey,
    issueId: located.issueId,
    projectKey: located.projectKey,
    cloudId: located.cloudId,
    limit: Number(payload.limit) > 0 ? Math.min(Number(payload.limit), 8) : 5,
  });
  return {
    matches: result.related.map(publicMatch),
    capturedOnIssue: result.capturedHere.map((decision) => ({
      title: decision.title,
      summary: decision.summary,
      decidedBy: decision.decidedBy?.displayName || 'Unknown',
      decidedAt: decision.decidedAt,
      source: decision.source?.url || null,
    })),
    sources: result.sources,
    llm: result.llm,
    note: result.related.length
      ? 'Use these matches. Do not invent a decision, a person, or a date that is not in the list.'
      : 'No earlier decision matched. Say so, and offer to record one if the user is stating a decision.',
  };
}

export async function listForAgent(payload = {}) {
  const projectKey = cleanText(payload.projectKey, 20).toUpperCase();
  const limit = Number(payload.limit) > 0 ? Math.min(Number(payload.limit), 20) : 10;
  const all = await listStoredDecisions();
  const filtered = projectKey ? all.filter((decision) => !decision.projectKey || decision.projectKey === projectKey) : all;
  return {
    decisions: filtered.slice(0, limit).map((decision) => ({
      id: decision.id,
      title: decision.title,
      summary: decision.summary,
      status: decision.status,
      supersededBy: decision.supersededBy || null,
      decidedBy: decision.decidedBy?.displayName || 'Unknown',
      decidedAt: decision.decidedAt,
      projectKey: decision.projectKey,
      source: decision.source?.url || decision.source?.type || null,
    })),
  };
}

async function resolveActor(client, context = {}) {
  const actor = await getCurrentUser(client);
  if (!actor.accountId && context.accountId) actor.accountId = context.accountId;
  return actor;
}

export async function supersedeStoredDecision({ payload = {}, context = {}, actor: providedActor = null } = {}) {
  const client = clientFor(false);
  const actor = providedActor || (await resolveActor(client, context));
  const id = cleanText(payload.id, 80);
  const titleQuery = normalizeTitle(payload.title);

  let target = id ? await getStoredDecision(id) : null;
  if (!target && titleQuery) {
    const all = await listStoredDecisions();
    target = all.find((item) => normalizeTitle(item.title) === titleQuery) || null;
  }
  if (!target && payload.title && payload.summary) {
    target = decisionFromInput(
      {
        title: payload.title,
        summary: payload.summary,
        rationale: payload.rationale,
        status: 'superseded',
        projectKey: payload.projectKey,
        sourceUrl: payload.sourceUrl,
        sourceType: 'manual',
        decidedByName: payload.decidedByName,
      },
      actor,
    );
  }
  if (!target) {
    throw new Error('Could not find that decision in the log. Pass its id or exact title.');
  }

  const updated = markSuperseded(
    target,
    {
      supersededById: payload.supersededById,
      supersededByTitle: payload.supersededByTitle,
      reason: payload.reason,
    },
    actor,
  );
  await upsertDecision(updated);
  return {
    superseded: true,
    id: updated.id,
    title: updated.title,
    status: updated.status,
    supersededBy: updated.supersededBy,
  };
}

export async function recordFromAction({ payload = {}, context = {}, postToIssue = false } = {}) {
  const located = issueFromContext(payload, context);
  const client = clientFor(false);
  const actor = await getCurrentUser(client);
  if (!actor.accountId && located.accountId) actor.accountId = located.accountId;
  const decision = decisionFromInput(
    {
      title: payload.title,
      summary: payload.summary,
      rationale: payload.rationale,
      status: payload.status,
      projectKey: located.projectKey,
      sourceUrl: payload.sourceUrl,
      issueKey: located.issueKey,
      issueId: located.issueId,
      sourceType: located.issueKey ? 'jira-comment' : 'manual',
      decidedByName: payload.decidedByName,
    },
    actor,
  );
  await upsertDecision(decision);

  let superseded = null;
  if (payload.supersedesId || payload.supersedesTitle) {
    try {
      superseded = await supersedeStoredDecision({
        payload: {
          id: payload.supersedesId,
          title: payload.supersedesTitle,
          summary: payload.supersedesSummary,
          sourceUrl: payload.supersedesSourceUrl,
          decidedByName: payload.supersedesByName,
          supersededById: decision.id,
          supersededByTitle: decision.title,
          reason: payload.rationale || `Replaced by ${decision.title}`,
        },
        context,
        actor,
      });
    } catch {
      superseded = null;
    }
  }

  let commentId = null;
  let commentError = null;
  const shouldPost = postToIssue === true || payload.postToIssue === true;
  if (shouldPost && located.issueKey) {
    try {
      commentId = await postComment(client, located.issueKey, recordToAdf(decision));
    } catch (error) {
      commentError = errorMessage(error);
    }
  }
  return {
    recorded: true,
    id: decision.id,
    title: decision.title,
    summary: decision.summary,
    status: decision.status,
    decidedBy: decision.decidedBy.displayName,
    decidedAt: decision.decidedAt,
    supersededId: superseded?.id || null,
    commentId,
    commentError,
  };
}

export async function investigateForPanel(context) {
  const located = issueFromContext({}, context);
  const client = clientFor(false);
  const [result, watch] = await Promise.all([
    investigate({
      client,
      issueKey: located.issueKey,
      issueId: located.issueId,
      projectKey: located.projectKey,
      cloudId: located.cloudId,
    }),
    getWatch(),
  ]);
  return { ...result, watch };
}

export async function badgeForIssue(payload = {}) {
  const located = issueFromContext(payload, payload);
  const client = clientFor(false);
  try {
    const result = await investigate({
      client,
      badge: true,
      issueKey: located.issueKey,
      issueId: located.issueId,
      projectKey: located.projectKey,
      cloudId: located.cloudId || payload.cloudId,
    });
    const top = result.related[0];
    if (!top) {
      return { status: { type: 'lozenge', value: { label: 'None yet', type: 'default' } } };
    }
    if (top.confidence >= 0.72) {
      return { status: { type: 'lozenge', value: { label: 'Decided', type: 'moved' } } };
    }
    return { status: { type: 'lozenge', value: { label: 'Maybe', type: 'inprogress' } } };
  } catch {
    return { status: { type: 'lozenge', value: { label: 'Check', type: 'default' } } };
  }
}

export async function recordFromPanel(payload, context) {
  return recordFromAction({ payload, context, postToIssue: true });
}

export async function syncMacro(payload = {}, context = {}) {
  const contentId = payload.contentId || context.extension?.content?.id;
  if (!contentId) return { saved: false, reason: 'Open the published page to save this decision.' };
  const title = payload.title;
  const summary = payload.summary;
  const actor = await getCurrentUser(clientFor(false));
  if (!actor.accountId && context.accountId) actor.accountId = context.accountId;
  const decision = decisionFromInput(
    {
      id: `macro_${String(contentId).replace(/[^\w:-]/g, '').slice(0, 24)}_${slug(title)}`.slice(0, 80),
      title,
      summary,
      rationale: payload.rationale,
      status: payload.status,
      sourceType: 'confluence-macro',
      contentId,
      pageId: contentId,
      decidedByName: payload.decidedByName,
      sourceLabel: 'Confluence decision record',
    },
    actor,
  );
  const existing = await getStoredDecision(decision.id);
  if (
    existing &&
    existing.title === decision.title &&
    existing.summary === decision.summary &&
    (existing.rationale || '') === (decision.rationale || '') &&
    existing.status === decision.status &&
    existing.decidedBy?.displayName === decision.decidedBy.displayName
  ) {
    return { saved: true, id: decision.id, unchanged: true };
  }
  if (existing?.decidedAt) decision.decidedAt = existing.decidedAt;
  let siteUrl = null;
  try {
    siteUrl = await getSiteUrl(clientFor(false));
  } catch {
    siteUrl = null;
  }
  if (siteUrl) {
    decision.source.url = `${siteUrl.replace(/\/$/, '')}/wiki/pages/viewpage.action?pageId=${contentId}`;
  }
  await upsertDecision(decision);
  return { saved: true, id: decision.id, title: decision.title };
}

export async function removeDecision(payload = {}) {
  return deleteDecision(payload.id);
}

export async function updateWatch(payload = {}) {
  return setWatch(payload.autoComment);
}

export async function seedDemo() {
  const decisions = await loadDemoDecisions();
  return { seeded: decisions.length };
}

export async function listForPage(context = {}) {
  const projectKey = context.extension?.project?.key || null;
  const [decisions, watch] = await Promise.all([listStoredDecisions(), getWatch()]);
  return { decisions, watch, projectKey };
}

export async function maybeCommentOnEvent(event = {}) {
  const watch = await getWatch();
  if (!watch.autoComment) return { skipped: 'watch-off' };
  if (!eventTouchesText(event)) return { skipped: 'unrelated-change' };

  const issue = event.issue || {};
  const issueKey = issue.key;
  if (!issueKey) return { skipped: 'no-issue' };

  const client = clientFor(true);
  let summary = typeof issue.fields?.summary === 'string' ? issue.fields.summary : '';
  let description = typeof issue.fields?.description === 'string' ? issue.fields.description : adfToText(issue.fields?.description);
  if (!summary) {
    try {
      const fetched = await fetchIssue(client, issueKey);
      summary = fetched.summary;
      description = fetched.description;
    } catch (error) {
      return { skipped: 'issue-unreadable', detail: errorMessage(error) };
    }
  }
  const debate = detectDebate(`${summary}\n${description}`);
  if (!debate.isDebate) return { skipped: 'not-a-debate' };

  const result = await investigate({
    client,
    asApp: true,
    issueKey,
    issueId: issue.id,
    projectKey: issue.fields?.project?.key || projectKeyFromIssue(issueKey),
    summary,
    description,
    cloudId: event.context?.cloudId || null,
  });
  const top = result.related[0];
  if (!top || top.confidence < 0.62) return { skipped: 'low-confidence', confidence: top?.confidence || 0 };

  const noticeKey = issue.id || issueKey;
  if (await hasNotice(noticeKey, top.decision.id)) return { skipped: 'already-noted' };
  await postComment(client, issueKey, noticeToAdf(top));
  await markNotice(noticeKey, top.decision.id);
  return { commented: true, decisionId: top.decision.id, confidence: top.confidence };
}
