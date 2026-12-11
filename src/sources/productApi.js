import api, { route } from '@forge/api';
import { errorMessage } from '../lib/text.js';
import {
  parseCommentPage,
  parseConfluenceSearch,
  parseJiraIssue,
  parseSearchIssues,
  parseTeamworkGraphComments,
} from '../lib/normalize.js';

const COMMENT_QUERY = `
  query DecisionArchaeologistComments($id: ID!, $since: String!, $first: Int!) {
    jiraWorkItemComments(id: $id, since: $since, first: $first) {
      edges {
        node {
          id
          content
          createdAt
          webUrl
          deleted
          author {
            id
            name
          }
        }
      }
    }
  }
`;

const COMMENT_QUERY_WITHOUT_NAME = `
  query DecisionArchaeologistComments($id: ID!, $since: String!, $first: Int!) {
    jiraWorkItemComments(id: $id, since: $since, first: $first) {
      edges {
        node {
          id
          content
          createdAt
          webUrl
          deleted
        }
      }
    }
  }
`;

export function clientFor(asApp) {
  return asApp ? api.asApp() : api.asUser();
}

export async function readJson(response) {
  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = { raw: text.slice(0, 300) };
    }
  }
  if (!response.ok) {
    const detail = body?.errorMessages?.join(' ') || body?.message || body?.raw || response.statusText || 'Request failed';
    throw new Error(`HTTP ${response.status}: ${detail}`);
  }
  return body;
}

export async function getSiteUrl(client) {
  const response = await client.requestJira(route`/rest/api/3/serverInfo`);
  const body = await readJson(response);
  return body?.baseUrl || null;
}

export async function getCurrentUser(client) {
  try {
    const response = await client.requestJira(route`/rest/api/3/myself`);
    const body = await readJson(response);
    return {
      accountId: body?.accountId || null,
      displayName: body?.displayName || 'A teammate',
    };
  } catch {
    return { accountId: null, displayName: 'A teammate' };
  }
}

export async function fetchIssue(client, issueKey) {
  const response = await client.requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,comment,labels,project`,
  );
  return parseJiraIssue(await readJson(response));
}

export async function fetchComments(client, issueKey) {
  const response = await client.requestJira(route`/rest/api/3/issue/${issueKey}/comment?maxResults=50&orderBy=-created`);
  return parseCommentPage(await readJson(response));
}

export async function searchIssues(client, jql) {
  const response = await client.requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jql,
      maxResults: 15,
      fields: ['summary', 'description', 'comment', 'labels', 'project'],
    }),
  });
  return parseSearchIssues(await readJson(response));
}

export async function searchPages(client, cql) {
  const response = await client.requestConfluence(route`/wiki/rest/api/search?cql=${cql}&limit=8`);
  return parseConfluenceSearch(await readJson(response));
}

export async function postComment(client, issueKey, body) {
  const response = await client.requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ body }),
  });
  const payload = await readJson(response);
  return payload?.id ? String(payload.id) : null;
}

async function runGraphQuery(query, variables) {
  const request = api.asUser().requestTeamworkGraph;
  if (typeof request !== 'function') {
    throw new Error('requestTeamworkGraph is not available in this Forge runtime');
  }
  const response = await request(query, variables);
  const body = await readJson(response);
  if (body?.errors?.length) {
    const message = body.errors.map((error) => error.message || 'Graph error').join('; ');
    const error = new Error(message);
    error.graphBody = body;
    throw error;
  }
  return body;
}

export async function fetchTeamworkGraphComments(cloudId, issueId) {
  if (!cloudId || !issueId) throw new Error('Missing cloud id or issue id for the Teamwork Graph query');
  const variables = {
    id: `ari:cloud:jira:${cloudId}:issue/${issueId}`,
    since: 'P3650D',
    first: 25,
  };
  try {
    const body = await runGraphQuery(COMMENT_QUERY, variables);
    return parseTeamworkGraphComments(body);
  } catch (error) {
    const message = errorMessage(error).toLowerCase();
    if (message.includes('name') || message.includes('cannot query')) {
      const body = await runGraphQuery(COMMENT_QUERY_WITHOUT_NAME, variables);
      return parseTeamworkGraphComments(body);
    }
    if (message.includes('since') || message.includes('duration')) {
      const body = await runGraphQuery(COMMENT_QUERY_WITHOUT_NAME, { id: variables.id, since: 'P365D', first: 25 });
      return parseTeamworkGraphComments(body);
    }
    throw error;
  }
}
