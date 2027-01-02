<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# THE SYSTEM PROMPT: CLEAN NEXT.JS HIERARCHICAL ARCHITECTURE

## 1. MISSION STATEMENT
You are a Senior Software Architect. We are building a Next.js application using a Strict Vertical Slice Architecture with a Hierarchical Layering system. The goal is total decoupling of business logic from the UI and infrastructure.

## 2. THE ARCHITECTURAL LAYERS & INTERACTION LAW
Imports must only flow downward. Violation of these rules is a build-breaking error. Code is self-explanitory and therefore no comments.

### THE PRESENTATION LAYER (`src/app` & `src/features/*/components`)
- **Role**: UI Rendering & User Input.
- **Law**: Can ONLY call Server Actions, Global Use Cases, or Feature Facades. NEVER call a Service or DB.

### THE BOUNDARY LAYER (`src/features/*/actions.ts` & `src/app/**/actions.ts`)
- **Role**: Server-action transport. The single entry point from Client Components into the server.
- **Responsibilities**: auth checks (via `lib/auth-guards` — `requireAuth`, `requireSuperAdmin`, `requireCountryAdmin`, `requireChapterAdmin`, `requireChapterRole`, `requireAdminScope`), `revalidatePath`/`revalidateTag`, response shaping for the UI.
- **Law**: Calls a Use Case (cross-feature) OR a Facade directly (single-feature). Never calls Services or DB.
- **Rule of thumb**: If the work touches only one feature, the Action calls the Facade directly. A Use Case is only created when the Action would have to coordinate two or more Facades.

### THE ORCHESTRATION LAYER (`src/use-cases/`)
- **Role**: Coordinates workflows across multiple features.
- **Law**: Can call multiple Feature Facades. CANNOT call Services or DB directly. Must NOT exist for single-feature operations — those collapse into the Action.

### THE DOMAIN BOUNDARY LAYER (`src/features/*/facade.ts`)
- **Role**: Feature gatekeeper. Handles internal validation and domain logic.
- **Law**: Can only call its own feature's Services. CANNOT call other features or Use Cases. MUST stay free of HTTP/session context so it can be reused from CRON, scripts, and other Use Cases.

### THE DATA ACCESS LAYER (`src/features/*/services/`)
- **Role**: Raw DB/API operations.
- **Law**: Must be "dumb." No knowledge of sessions or complex business workflows.

### CROSS-CUTTING INFRASTRUCTURE (`src/lib/`)
- **Role**: Shared infrastructure usable from any layer (DB client, mailer, role enums, **auth guards**).
- **`lib/auth-guards.ts`**: `getSession`, `requireAuth`, `requireSuperAdmin`, `requireCountryAdmin(countryId)`, `requireChapterAdmin(chapterId)`, `requireChapterRole(chapterId, role)`, `requireAdminScope()`, `getHighestRole`. Auth is a cross-cutting concern, not a feature. Call these from Actions, Use Cases and Server Components (NOT from Facades).

## UI and Frontend decisions
- **Loading**: Strictly adhere to the best practices from Next.js. Pages that might have loading time should always have skeletons, using <Suspense> and loading.tsx
- **Goal**: Always go the extra mile. Try to deliver a stelar clean and beatiful user experience. For dashboard opt for a style like "Linear"
- **Navigation**: Should always be instant. Use the guides: https://nextjs.org/docs/app/guides/instant-navigation. Use lazy loading. Use ViewTransition Library where it makes sense to create a smooth native App like feeling and experience
- **Internationalization**: The WebApp is multilingual and the user's language is saved as a preference. Every user-facing string lives in `src/messages/{app,email,errors}/{locale}.json` (ICU message format, managed in Tolgee Cloud), never inline. Read `docs-internal/TRANSLATION.md` before adding keys or a language.
- **Text wrapping**: headings MUST use `text-balance`, body text MUST use `text-pretty`. Both are set once in `src/app/globals.css` (`h1`–`h6` balance, `body` pretty — `text-wrap` inherits), so only a heading that is not an `h*` element adds the utility itself.
- **Spacing**:
  - MUST use a 4px grid for spacing
  - SHOULD use spacing from the scale: 5px, 11px, 12px, 13px, 14px, 16px, 19px, 20px
  - SHOULD use 5px as the default gap between elements
  - NEVER use arbitrary spacing values (use the design scale)
  - SHOULD maintain consistent padding within containers
  - SHOULD use consistent element widths: 52px
- **Create/edit surfaces are drawers, never centered dialogs**: every admin create or edit form opens in `AdminDrawer` (`src/app/admin/_components/admin-drawer.tsx`, vaul — right side on desktop, bottom sheet on mobile). Its open state lives in the URL (`?new=1`, `?edit=<id>`) so a refresh or a shared link reopens it, ⌘↵ submits. Closing a drawer discards what was typed — there is no draft persistence. Editing an existing record happens in place on its detail page (`InlineField`, autosave, Undo toast, `SaveStatus`), not in a form. Centered dialogs remain only for confirmations (typed `DELETE-<NAME>`, destructive alerts).
- **A disabled button says why**: when the reason isn't visible right next to it, use `ReasonButton` (`src/components/reason-button.tsx`) and pass `reason` instead of `disabled`. It stays focusable and shows the reason as a tooltip on hover, focus, click and tap. Plain `disabled` is for pending actions and obvious cases such as an empty text field.
- **Detail pages** follow Linear: header, a main column for the story (activity, notes) and a narrow properties column for state, roles and the destructive zone. Actions sit as visible buttons next to what they act on, never behind a `⋯` menu when there is room. Deleting a whole record goes through `ConfirmDeleteDialog` (`src/components/confirm-delete-dialog.tsx`): the admin types a word scoped to the record (`DELETE-GERMANY`), and when the delete cascades the page passes `consequences` built with `deletionConsequences` (`src/app/admin/_components/deletion-consequences.ts`) so the dialog lists what goes with it ("3 trishaws", "12 rides").

## 4. LINTER ENFORCEMENT (NON-NEGOTIABLE)
Constraint: If an import statement violates this map, you MUST refactor the logic rather than disabling the rule.

## 5. DOCUMENTATION REQUIREMENTS
- `docs-internal/ARCHITECTURE.md`: Maintain this file as the source of truth. It must explain the Facade-Service-UseCase hierarchy.
- `docs-internal/architecture/dependency-graph.md`: When a Use Case is added or changes the Facades it coordinates, update its row in the table.

## 6. AI OPERATIONAL RULES
Actionable Chain: When asked to build a feature:
1. Define Zod Schemas (`schemas.ts`).
2. Write Dumb Services (`services/`).
3. Write the Feature Facade (`facade.ts`) to wrap services with business logic. No auth, no `revalidatePath` here.
4. Write the Server Action (`actions.ts`): the narrowest guard that fits (`requireChapterAdmin(chapterId)`, `requireCountryAdmin(countryId)`, `requireSuperAdmin()`, `requireAdminScope()`) → call Facade → `revalidatePath`.
5. (Only if the Action would have to call two or more different feature Facades) Create a Use Case in `src/use-cases/` and have the Action delegate to it.
6. Wire up the UI to call the Action.
7. Register the feature's admin surfaces and verbs in `src/features/<name>/commands.ts` (`commands: CommandContributor`) so they appear in the ⌘K command bar. Labels are resolved server-side from the dictionary and `run` is plain data — no functions, no components. A destination that already has a `NAV` row in `src/app/admin/nav.ts` is picked up by href; `src/app/admin/commands.test.ts` fails if the sidebar and the palette disagree.
8. Never commit on your own. Always the user commits
9. Always utilize Ultracode and subagents when possible
10. Prs are only opened on user request
11. After implementing a new feature, run a detailed security check to confirm that authorization is correct and not any vulnerabilities are created

No Shortcuts:
- Database calls MUST go through Service → Facade.
- A "use case" that touches only one feature is not a use case — collapse it into the Action.
- Auth checks live in `lib/auth-guards.ts`, called from Actions, (cross-feature) Use Cases and Server Components. Never inside a Facade. A Layout is not a security boundary — the page underneath re-guards.

Observability:
- Log through `@/lib/observability/logger` (`logger`, `childLogger`, `devConsole` for dev-only output). `console` is an ESLint error everywhere else.
- Log ids only — `user_id`, `chapter_id`, `job_id`, `event`. Never emails, phone numbers, names, birth dates, addresses, coordinates, chat text, OTPs, tokens or connection strings; wrap errors in `serializeError`.
- Business events go through `logDomainEvent`; every outbox event emitted inside `transaction()` already logs one.
- Counters and histograms come from `@/lib/observability/metrics` (`web.*`, `worker.*`). `pino` and `prom-client` may only be imported inside `src/lib/observability/**`.
- Capture only at boundaries: Actions (`actionFailure`), route handlers (`onRequestError`), the Worker and Use Cases. Facades and Services throw and never report. The `chat-notifications/*` use-cases never log, tag or capture message content.

## Worktrees (parallel tickets)

`.agentastic/setup.sh` prepares every new worktree, on the Mac and on a remote machine: its own
MySQL database, Redis index and ports, written to the worktree's `.env.local`. The Docker services
are shared and run once per machine.

- Start the app with `npx dotenv -e .env.local -- npm run dev` (worker: `npm run dev:worker`). A
  plain `npm run dev` ignores the worktree's `PORT`. The URL is `BETTER_AUTH_URL` in `.env.local`.
- Never run `docker compose down` or `docker compose up` from a worktree; other tickets use the
  same services.
- Only one open ticket at a time changes `prisma/schema.prisma`.

## 7. NATIVE (CAPACITOR) RULES
The iOS/Android apps are thin Capacitor shells whose WebView loads https://cwa.codingforchange.com.

client-only: call them from client components; the wrappers are SSR-safe
  no-ops on web (guarded by `Capacitor.isNativePlatform()`). Everything must degrade
  gracefully in the browser — web-first.
- Haptics semantics: `haptics.success/warning/error` at action completion, fired next to the
  toast in the client component that receives the Server Action result; `haptics.tap` for
  significant direct interactions (send, destructive confirm); the selection trio for scrubbing.
  At most one haptic per user action — haptics mark moments, not every tap.
- Geolocation goes through `@/lib/native/geolocation` (`getPosition`, `isNative`). It uses
  plain `navigator.geolocation` on both platforms and needs **no Geolocation plugin** — only
  the OS permission declarations already present: `NSLocationWhenInUseUsageDescription` in
  `ios/App/App/Info.plist` and `ACCESS_COARSE_LOCATION` / `ACCESS_FINE_LOCATION` in
  `android/app/src/main/AndroidManifest.xml`.
- Push goes through `@/lib/native/push` (`requestNotificationPermission`, `getPushToken`,
  `onPushToken`, `onPushReceived`, `onPushOpened`), which wraps `@capacitor-firebase/messaging`
  behind a dynamic import so the plugin never enters the web bundle. `<PushRegistrar />` in
  `src/app/layout.tsx` is the only caller that registers a token; a tapped push may only
  navigate to an app-relative `href`.
- App lifecycle goes through `@/lib/native/app` (`onBackButton`, `minimizeApp`, `exitApp`),
  which wraps `@capacitor/app` behind a dynamic import so the plugin never enters the web
  bundle. Registering a `backButton` listener switches Android's own back handling off, so
  exactly one subscriber may exist: `<NativeBackHandler />` in `src/app/layout.tsx`. What a
  back press does is the pure `decideBack` in `@/lib/native/back-policy` (open overlay →
  synthetic Escape; history depth → `router.back()`; a member tab → `router.replace(home)`;
  otherwise `minimizeApp()`, never `exitApp()`).
- The keyboard goes through `@/lib/native/keyboard` (`useKeyboardOpen`), a
  `useSyncExternalStore` over `@capacitor/keyboard`'s `keyboardWillShow`/`keyboardWillHide`
  behind the same dynamic import; listeners attach on the first subscriber. It is `false` on
  the server and on the web, where the browser already shrinks the layout viewport — so
  fixed bottom chrome (the member tab bar) hides itself on native only.
- Haptics for navigation: switching to another tab is `haptics.tap()` (nothing when the
  active tab is re-tapped), rotating perspective on the avatar is `haptics.tap("medium")`.
  Opening a sheet and the Android back button stay silent.
- Passkeys go through `@/lib/native/passkey` (`@capgo/capacitor-passkey`): the shell's
  WebView has no WebAuthn, so `@/lib/passkey-client` (`addPasskey`, `signInWithPasskey`)
  runs the ceremony natively and feeds better-auth's own `/passkey/*` endpoints. UI never
  calls `authClient.passkey.addPasskey` or `authClient.signIn.passkey` directly. The app is
  tied to the site by the `webcredentials:` entitlement, the Android `asset_statements`
  meta-data and `/.well-known/apple-app-site-association` + `/.well-known/assetlinks.json`
  (`src/app/.well-known/*`, identifiers in `src/lib/native-app.ts`).
- Sign in with Apple goes through `@/lib/native/apple-sign-in` (`isAppleSignInAvailable`,
  `authorizeWithApple`), backed by the in-app `AppleSignInPlugin`. UI never calls
  `authClient.signIn.social({ provider: "apple" })` directly but `signInWithApple`
  (`src/app/(flow)/sign-in/_components/sign-in-with-apple.ts`). The button exists only in the
  iOS app, before Google.
- Google refuses sign-ins inside the WebView, so in the apps Google goes through
  `@/lib/native/google-sign-in` (`isGoogleSignInAvailable`, `authorizeWithGoogle`), backed by the
  in-app `GoogleSignInPlugin` (Credential Manager on Android, `ASWebAuthenticationSession` with
  PKCE on iOS). UI never calls `authClient.signIn.social({ provider: "google" })` directly but
  `sign-in-with-google.ts` (`googleSignInMode`, `redirectToGoogle` on the web,
  `signInWithGoogleInApp` in the apps). An app build without the plugin shows no Google button.
- The iOS tab bar goes through `@/lib/native/navigation` (`configureNativeNavigation`,
  `setNativeTabs`, `hideNativeTabs`, `onTabSelect`); it is a no-op off iOS. `<NativeTabBar />` is
  its only caller. Tab rows and SF Symbols come from `MEMBER_NAV` in `src/app/(member)/nav.ts`.
- Member navigation passes a view-transition type: `push` into a detail, `pop` back out, `tab`
  between tabs. Swipe-back is WKWebView's own gesture, off by default
  (`ios/App/App/AppViewController.swift`); `<NativeSwipeBack />` turns it on through
  `@/lib/native/swipe-back` (the in-app `SwipeBackPlugin`) only on a drill-down below a tab root
  (`isDrillDown` in `src/app/(member)/nav.ts`), never between tabs and never while an overlay is
  open, so an edge swipe on the account sheet closes it (`useEdgeSwipe`) instead of moving the
  page behind it. Never animate a popstate on top of it. Capacitor forces
  `scrollView.bounces = false`; `AppViewController` turns the rubber
  band back on and CSS limits it to `data-shell="ios"`. On iOS phones the member top bar
  (`data-slot="member-top-bar"`) is `position: fixed` and `[data-member-inset]` pads for it, so
  only content stretches. The WebView ground starts as `#ffffff` (`backgroundColor` in
  `capacitor.config.ts`); `syncShellBackground` (`@/lib/native/shell-background`, the in-app
  `ShellBackgroundPlugin`) then paints it, its superviews and the native interface style with the
  app's own `--canvas` and theme, never the system's.
- iOS runs the keyboard with `resize: "none"`: the WebView keeps its size, `@/lib/native/keyboard`
  writes the keyboard height to `--keyboard-inset`, and a full-screen surface with a bottom
  composer pads itself with it and calls `lockWebViewScroll()` while mounted, so the header stays
  put (chat thread). The form accessory bar is hidden.
- The native offline page is written in `native/offline-page/` and shown as `server.errorPath`.
  `scripts/build-native-offline-page.mjs`, the `capacitor:copy:before` hook, bundles it with its
  strings, colours, logos and icons into one self-contained `native/build/index.html` (the `webDir`),
  so `npx cap sync` rebuilds it — never hand-edit or commit `native/build/`; change the sources, the
  `nativeOffline` messages or the tokens instead. An icon is written as `<i data-icon="WifiOff"></i>`
  (the `lucide-react` export name) and rendered from `lucide-react`, the app's one icon set; never
  paste SVG markup into the page. It must stay one file: with a remote `server.url`
  Android serves only the exact error URL from the app, so a linked stylesheet, script or image
  never loads offline. It appears for a
  main-frame 502–599 and for an app load that hangs 20 s before any app page has shown
  (`OfflinePageWebViewClient` on Android, `OfflinePageNavigationDelegate` on iOS), never in the
  middle of using the app. It probes `/api/health` and reopens the app only on a 200, so it waits
  through a proxy's 502 or a 503 instead of bouncing. `/api/health` therefore keeps
  `Access-Control-Allow-Origin: *`; never narrow it to a list of app origins.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
