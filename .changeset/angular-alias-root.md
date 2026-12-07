---
"fragiola": patch
---

`fragiola add` in an Angular project without a `#/*` path mapping now writes under `src/` and suggests `"#/*": ["./src/*"]`, as in Vue and React and as Fragiola UI's installation docs say; it suggested `./src/app/*`, which broke the build of a block whose files go under `src/`. A plain target (a block's `components/blocks/…`) now goes where the aliases' root maps, so it sits beside the components its `#/components/blocks/…` imports name.
