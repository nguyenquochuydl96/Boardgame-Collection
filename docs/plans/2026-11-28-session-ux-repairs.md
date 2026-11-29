# Session result and mobile UX repairs — Implementation Plan

> **For implementer:** Use TDD throughout. Write failing test first. Watch it fail. Then implement.

**Goal:** Fix pending points results and the verified mobile/empty-state UX defects without changing Cloud Sync or the Session Share Card renderer.

**Architecture:** Keep result semantics centralized in `sessionResults.ts`; expose a read-only pending-state helper for list/detail UI. Keep timer state durable in the existing draft schema, but initialize a fresh wizard timer paused until a game is selected and progression begins. Mobile changes remain in responsive classes and existing page components.

**Tech Stack:** React 19, TypeScript, Vite, Tailwind v4, Zustand, Node test runner.

---

### Task 1: Result Pending semantic and UI

**Files:**
- Modify: `src/lib/sessionResults.ts`
- Modify: `src/lib/batch2.test.ts`
- Modify: `src/components/session/SessionCard.tsx`
- Modify: `src/pages/SessionDetailPage.tsx`

**Step 1: Write the failing test**
- Assert a completed points session with no finite player scores and no `winnerIds` is pending.
- Assert a points session with zero scores is not pending.

**Step 2: Run test — confirm it fails**
Command: `npm test -- --test-name-pattern="pending points"`

**Step 3: Write minimal implementation**
- Export a helper that detects only the completed/no-score/no-winner points case.
- Render the same `Result Pending` state in list and detail views.

**Step 4: Run test — confirm it passes**
Command: `npm test -- --test-name-pattern="pending points"`

### Task 2: New session timer and compact mobile stepper

**Files:**
- Modify: `src/pages/NewSessionPage.tsx`
- Modify: existing draft/timer test file if a unit seam exists.

**Step 1: Write failing test**
- Assert fresh draft defaults to a non-running timer until a selected game session begins.

**Step 2: Run test — confirm it fails**
Command: `npm test -- --test-name-pattern="fresh.*timer"`

**Step 3: Write minimal implementation**
- Fresh new-session state begins paused; preserve restored/rematch draft timer states.
- Start the timer when leaving the game picker with a selected game.
- Replace mobile six-card step strip with a clear current-step pill plus compact progress markers; keep desktop six-step navigation.

**Step 4: Run test — confirm it passes**
Command: `npm test -- --test-name-pattern="fresh.*timer"`

### Task 3: Mobile layout, tabs, zero states and picker guard

**Files:**
- Modify: `src/components/layout/AppShell.tsx`
- Modify: `src/components/layout/BottomNavBar.tsx`
- Modify: `src/pages/StatsPage.tsx`
- Modify: `src/components/stats/StatsOverviewTab.tsx`
- Modify: `src/pages/CollectionPage.tsx`
- Modify: `src/pages/SessionsPage.tsx`
- Modify: `src/pages/PickerPage.tsx`
- Modify: `src/pages/AddGamePage.tsx`
- Modify: `src/index.css`

**Step 1: Make small targeted responsive and copy changes**
- Reserve mobile content bottom inset for the floating nav.
- Improve inactive nav contrast.
- Use horizontally scrollable/non-clipping stats tabs with visible affordance.
- Use natural zero-data H-index copy.
- Avoid duplicate empty-state CTAs.
- Disable invalid picker draw state and point users to player/game prerequisites.
- Add a clear manual-entry continuation cue after long BGG search results.
- Raise muted variable contrast in both themes.

### Task 4: Verify and browser QA

**Files:** no source changes expected.

1. Run `npm run lint`, `npm test`, `npm run build`, `git diff --check`.
2. Seed temporary localStorage data while blocking Supabase traffic.
3. QA desktop 1280×800 and mobile 390×844 in light/dark mode: bottom nav, stats tabs, stepper/timer, pending card/detail, picker guards and console errors.
4. Stop all test servers; do not commit or push.
