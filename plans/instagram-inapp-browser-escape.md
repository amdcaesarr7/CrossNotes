# Plan: escape the Instagram in-app browser

## Problem
Links shared on Instagram open in its in-app browser. That webview blocks or breaks
sign-in, push notifications, "Add to Home Screen" and the PWA install flow, and
users never reach their real browser.

## Reality check
- No plain link can force the default browser. `window.open` and `target="_blank"` stay inside the webview.
- Android: an `intent://` link fired from a user tap can jump out to a specific browser package (Chrome, Brave). It cannot target "the default browser". Instagram sometimes blocks it.
- iOS: no reliable scheme for Safari. `googlechromes://` only works if Chrome is installed.
- So: detect, then guide. Use the escape hatch where it works, instructions where it does not.

## Behavior
1. Detect on app load: `/Instagram/i.test(navigator.userAgent)` (also catch `FBAN|FBAV` for Facebook as a cheap extension).
2. If detected and not dismissed, show a bottom banner (not a blocking modal):
   - Text: "For the best experience, open CrossNotes in your browser."
   - Android: primary button "Open in browser" that fires the intent link on tap.
   - iOS and Android fallback: short steps "Tap the three dots, then Open in browser (or Open in Safari)".
   - Secondary button "Copy link" (clipboard API, with a select-text fallback).
   - Dismiss button, remembered for 7 days in localStorage.
3. Once the user is in a normal browser, the existing install soft prompt takes over. Do not show install UI inside the Instagram webview.
4. Keep Instagram users usable: the site must still work if they ignore the banner.

## Android intent link
Build from the current URL, tap-triggered only:

    intent://<host><path+query>#Intent;scheme=https;package=com.android.chrome;end

- Offer Chrome by default. Brave package is `com.brave.browser`; show it only if we add a picker later.
- If nothing happens within ~1.5s (page still visible), show the manual steps and Copy link.

## Files (suggested)
- `src/lib/inAppBrowser.ts`: detection helpers and intent URL builder.
- `src/components/InAppBrowserBanner.tsx`: the banner, accessible by design.
- `src/App.tsx`: mount next to `InstallSoftPrompt`.
- `src/crossnotes.css`: banner styles using existing theme variables.

## Accessibility (do not repeat the mascot mistakes)
- Real `<button>` elements with visible text labels, not icon-only.
- Banner is a labelled region (`role="region"` with `aria-label`), reachable in normal tab order, no focus trap.
- Touch targets at least 44px, fixed bar must not cover page content (add bottom padding while shown).
- Respect `prefers-reduced-motion`; no auto-dismiss timers.

## Edge cases
- Desktop and normal mobile browsers: banner never renders.
- Instagram on iOS vs Android: different button set, same banner.
- Already dismissed: stay hidden for 7 days.
- Deep links: preserve the full path and query when building the intent and copy link.
- Analytics: log banner shown, escape clicked, copy clicked (no personal data).

## Acceptance criteria
- Opening the site from an Instagram DM on Android shows the banner and "Open in browser" lands in Chrome on the same page.
- On iOS the steps and Copy link are shown, no broken buttons.
- Normal browsers see nothing new.
- Keyboard and screen reader users can reach and use every control.

## Out of scope
Forcing the system default browser, any iOS Safari hack, Instagram API integration.
