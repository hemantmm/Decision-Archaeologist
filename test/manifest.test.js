import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

test('manifest.yml passes the Forge manifest schema', async () => {
  const require = createRequire(import.meta.url);
  const { validate } = require('@forge/manifest');
  const result = await validate();
  const messages = (result.errors || []).map((error) => error.message).join('\n');
  assert.equal(result.success, true, messages);
});
