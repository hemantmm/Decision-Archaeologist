const STOPWORDS = new Set(
  `a an the and or not for with from that this we our their you your they them
is are was were be been being do does did done using use used to of in on at by
as if it its into over per about than then so just only also can could should
would will wont dont why how what when who which new old keep kept make made
have has had having no nor but because after before again here there please
help need needs want wanted looking look data team service services really
still across while where other more most some such them into from with this
that have been were will would could should about issue ticket task story bug
update updated please thanks thank hello hey just very much many`.split(/\s+/),
);

const ALIASES = new Map([
  ['limiter', 'limit'],
  ['limits', 'limit'],
  ['limiting', 'limit'],
  ['sessions', 'session'],
  ['caches', 'cache'],
  ['cached', 'cache'],
  ['caching', 'cache'],
  ['flags', 'flag'],
  ['branches', 'branch'],
  ['branching', 'branch'],
  ['frontends', 'frontend'],
  ['microfrontends', 'microfrontend'],
  ['databases', 'database'],
  ['queries', 'query'],
  ['counters', 'counter'],
]);

function alias(token) {
  return ALIASES.get(token) || token;
}

export function tokenize(text) {
  if (!text) return [];
  return String(text)
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9+#]+/g, ' ')
    .split(/\s+/)
    .map(alias)
    .filter((token) => token.length > 2 && !/^\d+$/.test(token) && !STOPWORDS.has(token));
}

export function unique(values) {
  return [...new Set(values)];
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function round2(value) {
  return Math.round(value * 100) / 100;
}

export function normalizeTitle(title) {
  return tokenize(String(title || '').replace(/\badr[-\s]?\d+\b/gi, '')).join(' ');
}

export function searchTerms(text, limit = 4) {
  const tokens = unique(tokenize(text)).filter((token) => token.length >= 4);
  return tokens.sort((a, b) => b.length - a.length || a.localeCompare(b)).slice(0, limit);
}

export function adfToText(node) {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  if (typeof node !== 'object') return '';
  if (node.type === 'text') return node.text || '';
  if (node.type === 'hardBreak') return '\n';
  if (node.type === 'mention') return `${node.attrs?.text || ''} `;
  if (node.type === 'emoji') return node.attrs?.shortName || '';
  const children = Array.isArray(node.content) ? node.content.map(adfToText).join('') : '';
  if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'listItem') {
    return `${children}\n`;
  }
  return children;
}

export function stripHtml(value) {
  return String(value || '')
    .replace(/@@@hl@@@|@@@endhl@@@/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

export function absoluteUrl(siteUrl, path) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  if (!siteUrl) return path;
  const base = String(siteUrl).replace(/\/$/, '');
  if (path.startsWith('/wiki') || path.startsWith('/browse')) return `${base}${path}`;
  if (path.startsWith('/spaces') || path.startsWith('/pages') || path.startsWith('/display')) {
    return `${base}/wiki${path}`;
  }
  return `${base}${path.startsWith('/') ? '' : '/'}${path}`;
}

export function cleanText(value, max) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function errorMessage(error) {
  const message = error?.message || String(error || 'Unknown error');
  return message.replace(/\s+/g, ' ').slice(0, 280);
}

export function projectKeyFromIssue(issueKey) {
  if (!issueKey) return null;
  return String(issueKey).replace(/-\d+$/, '') || null;
}
