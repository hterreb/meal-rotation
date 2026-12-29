// Config for the catalog-gap list only: `npx vitest run --config scripts/eval/vitest.gaps.mjs` (see README.md).
export default {
  define: { __APP_VERSION__: '"eval"' },
  test: { root: new URL('../..', import.meta.url).pathname, include: ['scripts/eval/gaps.eval.ts'] },
}
