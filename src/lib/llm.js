/**
 * Forge LLMs are optional and billed per call. This app does not depend on
 * them. Rovo does the reasoning, and the panel uses the deterministic ranker.
 * The flag is checked so a future opt-in cannot call a paid API by accident:
 * `@forge/llm` is not installed.
 */
export function forgeLlmEnabled(env = process.env) {
  return env.ENABLE_FORGE_LLM === 'true';
}

export function llmStatus(env = process.env) {
  if (!forgeLlmEnabled(env)) {
    return {
      enabled: false,
      reason: 'Forge LLMs are off. Rovo does the reasoning, and this app does not call a paid model API.',
    };
  }
  return {
    enabled: false,
    reason:
      'ENABLE_FORGE_LLM is set, but @forge/llm is not installed. Ranking stays deterministic so the flag cannot spend money by accident.',
  };
}
