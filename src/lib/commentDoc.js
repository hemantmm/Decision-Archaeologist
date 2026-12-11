import { formatDate, sourceLabel } from './format.js';

function textNode(text, marks) {
  const node = { type: 'text', text: String(text) };
  if (marks?.length) node.marks = marks;
  return node;
}

export function paragraphsToAdf(paragraphs) {
  return {
    type: 'doc',
    version: 1,
    content: paragraphs.filter(Boolean).map((paragraph) => ({
      type: 'paragraph',
      content: paragraph,
    })),
  };
}

export function recordToAdf(decision) {
  const paragraphs = [
    [textNode(`DECISION: ${decision.title}`, [{ type: 'strong' }])],
    [textNode(decision.summary)],
  ];
  if (decision.rationale) paragraphs.push([textNode(`Rationale: ${decision.rationale}`)]);
  paragraphs.push([
    textNode('Recorded by Decision Archaeologist so the next debate can find this.'),
  ]);
  return paragraphsToAdf(paragraphs);
}

export function noticeToAdf(match) {
  const decision = match.decision;
  const who = decision.decidedBy?.displayName || 'the team';
  const when = formatDate(decision.decidedAt);
  const terms = (match.matchedTerms || []).slice(0, 6).join(', ');
  const paragraphs = [
    [textNode('Decision Archaeologist', [{ type: 'strong' }])],
    [textNode('This looks like a debate the team already settled.')],
    [textNode(decision.title, [{ type: 'strong' }])],
    [textNode(decision.summary)],
    [
      textNode(
        `Decided by ${who}${when ? ` on ${when}` : ''}. Confidence: ${match.label}${terms ? ` (${terms})` : ''}.`,
      ),
    ],
  ];
  if (decision.source?.url) {
    paragraphs.push([
      textNode('Source: '),
      textNode('Open the record', [{ type: 'link', attrs: { href: decision.source.url } }]),
    ]);
  } else {
    paragraphs.push([textNode(`Source: ${sourceLabel(decision.source)}`)]);
  }
  return paragraphsToAdf(paragraphs);
}
