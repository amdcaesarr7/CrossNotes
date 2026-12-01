# Restore the Mew mascot overlay

The corner Mew overlay (MewStudyBuddy: persistent widget + celebration modal) is
temporarily disabled because of button accessibility problems (focus order,
keyboard access, overlay interfering with clicks, missing labels). No code was
deleted. Only a file was renamed and two lines in `App.tsx` were commented out.

## Renamed file

| Current name | Original name |
| --- | --- |
| `artifacts/crossnotes/src/components/MewStudyBuddy.tsx.disabled` | `artifacts/crossnotes/src/components/MewStudyBuddy.tsx` |

## Lines changed in `artifacts/crossnotes/src/App.tsx`

Import (line 14), originally:

```
import MewStudyBuddy from '@/components/MewStudyBuddy';
```

Mount (inside `<AuthStartupGate>`, after `<InstallSoftPrompt />`), originally:

```
<MewStudyBuddy />
```

## Restore steps

1. `git mv artifacts/crossnotes/src/components/MewStudyBuddy.tsx.disabled artifacts/crossnotes/src/components/MewStudyBuddy.tsx`
2. In `App.tsx`, replace the commented import line with the original import above.
3. In `App.tsx`, replace the `{/* MASCOT DISABLED ... */}` line with `<MewStudyBuddy />`.
4. Run `pnpm --filter ./artifacts/crossnotes typecheck` and open the app to confirm Mew shows.
5. Delete this file.

## Left untouched on purpose

- `Mew.tsx` (MewContext imports its `MituMood` type), `MewContext.tsx`, `MewMascot.tsx`
  (used by FirstUseTour), notifications, CSS. Pages that call `useMew()` still work;
  they just have no overlay to react to.
- Before re-enabling, fix: accessible names on buttons, keyboard focus order,
  `pointer-events` on the overlay, and reduced-motion handling.
