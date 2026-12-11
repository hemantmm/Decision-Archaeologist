const CUES = [
  [/why don'?t we/i, "why don't we"],
  [/why do we not/i, 'why do we not'],
  [/why not\b/i, 'why not'],
  [/should we (use|switch|adopt|move|replace)/i, 'should we'],
  [/re-?open(?:ing|ed)? the/i, 'reopen'],
  [/revisit/i, 'revisit'],
  [/instead of/i, 'instead of'],
  [/rather than/i, 'rather than'],
  [/have we (already )?decided/i, 'have we decided'],
  [/didn'?t we (already )?decide/i, "didn't we decide"],
  [/did we already/i, 'did we already'],
  [/last time we/i, 'last time we'],
  [/what about using/i, 'what about using'],
  [/can we use/i, 'can we use'],
  [/have we considered/i, 'have we considered'],
];

export function detectDebate(text) {
  const source = String(text || '');
  const cues = [];
  for (const [pattern, label] of CUES) {
    if (pattern.test(source) && !cues.includes(label)) cues.push(label);
  }
  return { isDebate: cues.length > 0, cues };
}

export function eventTouchesText(event = {}) {
  const type = String(event.eventType || '');
  if (type.includes('created')) return true;
  const items = event.changelog?.items || [];
  if (!items.length) return true;
  return items.some((item) => {
    const field = `${item.field || ''} ${item.fieldId || ''}`.toLowerCase();
    return field.includes('summary') || field.includes('description') || field.includes('comment');
  });
}
