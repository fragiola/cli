# Persistence

Save the layout and restore it on reload.

## Saving

The model serializes to JSON.

**For react:**

```tsx
import { Dockable } from "@fragiola/dockable-react";
```

**For vue:**

```vue
import { DockableRoot } from "@fragiola/dockable-vue";
```

**For angular:**

```ts
import { DockableRoot } from "@fragiola/dockable-angular";
```

## Restoring

Pass the saved JSON back to the model.
