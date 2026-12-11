import { kvs } from '@forge/kvs';

const INDEX_KEY = 'index:decisions';
const WATCH_KEY = 'settings:watch';

async function readIndex() {
  const ids = await kvs.get(INDEX_KEY);
  return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
}

export async function getStoredDecision(id) {
  if (!id || !/^[a-zA-Z0-9_:-]{1,80}$/.test(id)) return null;
  const value = await kvs.get(`decision:${id}`);
  return value?.id ? value : null;
}

export async function listStoredDecisions() {
  const ids = await readIndex();
  if (!ids.length) return [];
  const decisions = [];
  for (let i = 0; i < ids.length; i += 10) {
    const chunk = ids.slice(i, i + 10);
    const values = await Promise.all(chunk.map((id) => kvs.get(`decision:${id}`)));
    for (const value of values) {
      if (value?.id && value.title) decisions.push(value);
    }
  }
  return decisions;
}

export async function upsertDecision(decision) {
  await kvs.set(`decision:${decision.id}`, decision);
  const ids = await readIndex();
  const next = [decision.id, ...ids.filter((id) => id !== decision.id)].slice(0, 200);
  await kvs.set(INDEX_KEY, next);
  return decision;
}

export async function deleteDecision(id) {
  if (!id || !/^[a-zA-Z0-9_:-]{1,80}$/.test(id)) {
    throw new Error('That decision id is not valid.');
  }
  await kvs.delete(`decision:${id}`);
  const ids = await readIndex();
  await kvs.set(
    INDEX_KEY,
    ids.filter((existing) => existing !== id),
  );
  return { deleted: id };
}

export async function getWatch() {
  const value = await kvs.get(WATCH_KEY);
  return { autoComment: Boolean(value?.autoComment) };
}

export async function setWatch(autoComment) {
  const next = { autoComment: Boolean(autoComment) };
  await kvs.set(WATCH_KEY, next);
  return next;
}

export async function hasNotice(issueId, decisionId) {
  if (!issueId || !decisionId) return false;
  const value = await kvs.get(`notice:${issueId}:${decisionId}`);
  return Boolean(value);
}

export async function markNotice(issueId, decisionId) {
  await kvs.set(`notice:${issueId}:${decisionId}`, { at: new Date().toISOString() });
}
