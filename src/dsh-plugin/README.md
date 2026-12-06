# Moved

The DSH plugin now lives at [`plugin/`](../../plugin) at the repository root, as a real bundle
(`package.json` + `cordis.patch.yml` + `index.js` + locale, icon, and detail document).

It stays out of `src/` on purpose: `src/` is the Node/TypeScript runtime, while `plugin/` is a
package the Harness installs. The plugin holds no verification logic — it shells out to
`src/cli/verify.ts`.
