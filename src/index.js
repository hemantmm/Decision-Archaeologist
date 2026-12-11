import * as ForgeResolver from '@forge/resolver';
import {
  badgeForIssue,
  findRelated,
  investigateForPanel,
  listForAgent,
  listForPage,
  maybeCommentOnEvent,
  recordFromAction,
  recordFromPanel,
  removeDecision,
  seedDemo,
  supersedeStoredDecision,
  syncMacro,
  updateWatch,
} from './services/actions.js';

const makeResolver = ForgeResolver.makeResolver || ForgeResolver.default?.makeResolver;

export const handler = makeResolver({
  investigate: async ({ context }) => investigateForPanel(context),
  listDecisions: async ({ context }) => listForPage(context),
  recordDecision: async ({ payload, context }) => recordFromPanel(payload, context),
  supersedeDecision: async ({ payload, context }) => supersedeStoredDecision({ payload, context }),
  deleteDecision: async ({ payload }) => removeDecision(payload),
  setWatch: async ({ payload }) => updateWatch(payload),
  seedDemo: async () => seedDemo(),
  syncMacro: async ({ payload, context }) => syncMacro(payload, context),
});

export function findRelatedDecisions(payload, context) {
  return findRelated({ payload, context });
}

export function listDecisions(payload) {
  return listForAgent(payload || {});
}

export function recordDecision(payload, context) {
  return recordFromAction({ payload, context, postToIssue: payload?.postToIssue === true });
}

export function supersedeDecision(payload, context) {
  return supersedeStoredDecision({ payload: payload || {}, context });
}

export function onIssueEvent(event) {
  return maybeCommentOnEvent(event);
}

export function issueContextStatus(payload) {
  return badgeForIssue(payload);
}