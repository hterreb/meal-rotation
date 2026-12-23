// Config for the nutrition accuracy test only: `npx vitest run --config scripts/eval/vitest.nutrition.mjs` (see README.md).
export default {
  define: { __APP_VERSION__: '"eval"' },
  test: { root: new URL('../..', import.meta.url).pathname, include: ['scripts/eval/nutrition.eval.ts'] },
}
