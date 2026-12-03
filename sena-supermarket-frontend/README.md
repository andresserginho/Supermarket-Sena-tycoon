# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

## 3D model hosting

GLB files are fetched on demand through `/api/models/{filename}` from the private
Hugging Face dataset. The browser only calls that same-origin path. `HF_TOKEN`
stays on the server: the Vite dev middleware and the Vercel function attach it
as an `Authorization` header when they request Hugging Face.

For local development, put the token in `sena-supermarket-frontend/.env.local`:

```
HF_TOKEN=hf_...
```

Do not prefix it with `VITE_`. Vite exposes `VITE_` variables in the browser bundle.
`.env.local` is gitignored. On Vercel, set the same `HF_TOKEN` variable for
Production, Preview, and Development.
