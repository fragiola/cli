---
"fragiola": minor
---

`fragiola mcp` answers for one project, one framework and one kind:

- `get_docs` and `get_api` take `framework`: a page comes with that framework's code alone (the agent index's new `frameworkMarkdown`), the API list with that adapter's pages, an API page of another adapter points to the framework's own reference, and a library with no adapter for the framework says so. An adapter package given as the project (`@fragiola/dockable-vue`) says the framework too.
- `get_docs` and `get_api` take `heading` (one part of a page, by its text or link anchor), and `get_docs` takes `section` (one section of the page list).
- `search_fragiola` matches a query word by word, also searches the projects and the examples, and takes `project`.
- `get_component` and `get_install_command` take `kind` for a name that is both a library and a Fragiola UI component; the install answer no longer offers the Fragiola UI component to a framework it is not written for.
- API pages are tagged with the packages their section names, never the core alone for an adapter page; the server instructions no longer state that every library keeps its state in a model.
- `get_api` names the API pages that exist when a page is not found, and `get_docs` answers an example id with where the example runs.
