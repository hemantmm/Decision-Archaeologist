import { tokenize } from './text.js';

const MARKER = /^(?:\[decision\]|\*{0,2}decision\*{0,2})\s*[:\-—]\s*(.+)$/i;
const RATIONALE = /^(?:\*{0,2}rationale\*{0,2}|why)\s*[:\-—]\s*(.*)$/i;

export function parseDecisionComment(text) {
  if (!text || !String(text).trim()) return null;
  const lines = String(text)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line, index, all) => line.length > 0 || all[index - 1]?.length);
  const first = lines.find((line) => line.length > 0);
  if (!first) return null;
  const match = first.match(MARKER);
  if (!match) return null;
  const title = match[1].replace(/\*+/g, '').trim();
  if (title.length < 3) return null;

  const rest = lines.slice(lines.indexOf(first) + 1).map((line) => line.trim()).filter(Boolean);
  const summaryLines = [];
  const rationaleLines = [];
  let inRationale = false;
  for (const line of rest) {
    const rationaleMatch = line.match(RATIONALE);
    if (rationaleMatch) {
      inRationale = true;
      if (rationaleMatch[1]) rationaleLines.push(rationaleMatch[1].trim());
      continue;
    }
    if (inRationale) rationaleLines.push(line);
    else summaryLines.push(line);
  }

  return {
    title,
    summary: summaryLines.join(' ').trim() || title,
    rationale: rationaleLines.join(' ').trim(),
  };
}

export function commentsToDecisions(comments, meta = {}) {
  const decisions = [];
  for (const comment of comments || []) {
    if (!comment || comment.deleted) continue;
    const text = comment.text || comment.content || '';
    const parsed = parseDecisionComment(text);
    if (!parsed) continue;
    const commentId = comment.id != null ? String(comment.id) : null;
    decisions.push({
      id: commentId ? `comment_${commentId.replace(/[^\w:-]/g, '').slice(-48)}` : `comment_${decisions.length}`,
      title: parsed.title,
      summary: parsed.summary,
      rationale: parsed.rationale,
      status: 'accepted',
      decidedBy: {
        accountId: comment.author?.accountId || null,
        displayName: comment.author?.displayName || comment.author?.name || 'Unknown',
      },
      decidedAt: comment.created || comment.createdAt || null,
      projectKey: meta.projectKey || null,
      tags: tokenize(`${parsed.title} ${parsed.summary}`).slice(0, 12),
      source: {
        type: 'jira-comment',
        url:
          comment.webUrl ||
          (meta.siteUrl && meta.issueKey && commentId
            ? `${String(meta.siteUrl).replace(/\/$/, '')}/browse/${meta.issueKey}?focusedCommentId=${commentId}`
            : null),
        issueKey: meta.issueKey || null,
        issueId: meta.issueId || null,
        commentId,
        via: comment.via || 'jira-rest',
        label: 'Jira comment',
      },
    });
  }
  return decisions;
}
