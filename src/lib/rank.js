import { clamp, round2, tokenize, unique } from './text.js';

const HIGH = 0.72;
const MEDIUM = 0.5;

export function confidenceLabel(confidence) {
  if (confidence >= HIGH) return 'high';
  if (confidence >= MEDIUM) return 'medium';
  return 'low';
}

function tokensMatch(left, right) {
  if (left === right) return true;
  const longer = left.length >= right.length ? left : right;
  const shorter = left.length >= right.length ? right : left;
  return shorter.length >= 5 && longer.startsWith(shorter) && longer.length - shorter.length <= 3;
}

function hasToken(tokens, queryToken) {
  return tokens.some((token) => tokensMatch(queryToken, token));
}

function statusRank(status) {
  if (status === 'accepted') return 0;
  if (status === 'proposed') return 1;
  return 2;
}

function buildReasons({ matched, projectBoost, status, titleHit }) {
  const reasons = [];
  if (matched.length) reasons.push(`Shares ${matched.slice(0, 5).join(', ')}`);
  if (titleHit) reasons.push('The decision title appears in the question');
  if (projectBoost > 0) reasons.push('Recorded in this project');
  if (status === 'superseded') reasons.push('Superseded, so it ranks below an accepted decision');
  if (status === 'proposed') reasons.push('Still proposed, not an accepted decision');
  return reasons;
}

/**
 * Rank stored and harvested decisions against a question or issue text.
 * The score is deterministic: coverage of the question, how distinctive the
 * shared words are, project, status, and age. No model call is involved.
 */
export function rankDecisions(queryText, decisions, options = {}) {
  const now = options.now ?? Date.now();
  const limit = options.limit ?? 5;
  const minConfidence = options.minConfidence ?? 0.36;
  const projectKey = options.projectKey ?? null;
  const queryTokens = unique(tokenize(queryText));
  if (!queryTokens.length || !Array.isArray(decisions) || decisions.length === 0) return [];

  const docs = decisions.filter(Boolean).map((decision) => ({
    decision,
    titleTokens: tokenize(decision.title),
    bodyTokens: tokenize(
      [decision.summary, decision.rationale, ...(decision.tags || [])].filter(Boolean).join(' '),
    ),
  }));

  const documentFrequency = new Map();
  for (const doc of docs) {
    for (const token of new Set([...doc.titleTokens, ...doc.bodyTokens])) {
      documentFrequency.set(token, (documentFrequency.get(token) || 0) + 1);
    }
  }
  const corpusSize = docs.length;
  const idf = (token) => {
    const freq = documentFrequency.get(token) || 0;
    return Math.log(1 + (corpusSize - freq + 0.5) / (freq + 0.5));
  };

  const scored = [];
  for (const doc of docs) {
    const matched = [];
    let titleHits = 0;
    let bodyHits = 0;
    let idfSum = 0;
    for (const token of queryTokens) {
      const inTitle = hasToken(doc.titleTokens, token);
      const inBody = hasToken(doc.bodyTokens, token);
      if (!inTitle && !inBody) continue;
      matched.push(token);
      if (inTitle) titleHits += 1;
      else bodyHits += 1;
      idfSum += idf(token);
    }
    if (!matched.length) continue;
    if (queryTokens.length >= 4 && matched.length < 2) continue;

    const coverage = (titleHits * 1.35 + bodyHits) / queryTokens.length;
    const distinct = Math.min(idfSum / matched.length / 1.1, 1);
    const support = Math.min(matched.length / 3, 1);
    let confidence = (0.62 * Math.min(coverage, 1) + 0.38 * distinct) * (0.45 + 0.55 * support);

    const queryLower = String(queryText).toLowerCase();
    const titleLower = String(doc.decision.title || '').toLowerCase();
    const titleHit = titleLower.length > 12 && queryLower.includes(titleLower);
    if (titleHit) confidence += 0.08;

    let projectBoost = 0;
    if (projectKey && doc.decision.projectKey && doc.decision.projectKey === projectKey) {
      projectBoost = 0.04;
      confidence += projectBoost;
    }

    if (doc.decision.status === 'superseded') confidence -= 0.16;
    if (doc.decision.status === 'proposed') confidence -= 0.06;

    if (doc.decision.decidedAt) {
      const ageDays = (now - Date.parse(doc.decision.decidedAt)) / 86400000;
      if (!Number.isNaN(ageDays)) confidence += 0.03 * Math.exp(-Math.max(ageDays, 0) / 800);
    }

    if (matched.length === 1) confidence = Math.min(confidence, 0.42);
    confidence = clamp(confidence, 0, 0.99);
    const rounded = round2(confidence);
    if (rounded < minConfidence) continue;

    scored.push({
      decision: doc.decision,
      confidence: rounded,
      label: confidenceLabel(rounded),
      matchedTerms: [...matched].sort(),
      reasons: buildReasons({
        matched,
        projectBoost,
        status: doc.decision.status,
        titleHit,
      }),
    });
  }

  return scored
    .sort(
      (a, b) =>
        b.confidence - a.confidence ||
        statusRank(a.decision.status) - statusRank(b.decision.status) ||
        a.decision.title.localeCompare(b.decision.title),
    )
    .slice(0, limit);
}
