export function quoteTerm(term) {
  const clean = String(term || '')
    .toLowerCase()
    .replace(/[^a-z0-9+#_-]/g, '')
    .slice(0, 40);
  if (clean.length < 3) return null;
  return `"${clean}"`;
}

export function buildJql(terms) {
  const quoted = (terms || []).map(quoteTerm).filter(Boolean);
  if (!quoted.length) return null;
  return `(${quoted.map((term) => `text ~ ${term}`).join(' OR ')}) ORDER BY updated DESC`;
}

export function buildCql(terms) {
  const quoted = (terms || []).map(quoteTerm).filter(Boolean);
  if (!quoted.length) return null;
  const text = quoted.map((term) => `text ~ ${term}`).join(' OR ');
  return `type = page AND (label = "decision" OR label = "adr" OR title ~ "Decision" OR title ~ "ADR") AND (${text})`;
}
