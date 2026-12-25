# New member test cases

Walk-throughs of what a person who has never seen Focus Guild does in their
first ten minutes, written before launching to other people (2026-11-07).
Run them against a fresh account before each public release. Each case says
what the person does and what must be true; a case fails on the first "must"
that is not.

How to run them without touching the production database: see "Running
against a throwaway database" at the end.

## Who is visiting

- **Sam**, on a phone (375 px wide), has ADHD, has never heard the app's
  words (Route, Stragglers, Fuel check), and will leave if the first screen
  does not say what to do.
- **Kai**, on a laptop, uses only the keyboard (Tab, Enter, Esc, arrows).
- **Ren**, uses a screen reader (NVDA / VoiceOver) and needs every control
  named and every change announced.
- **Lee**, has low vision: browser zoom at 200 %, sometimes reduced motion on.

## The cases

### 0. Before signing in (Sam, Ren)
1. Open the app signed out (a build with the Clerk publishable key).
2. Must: the screen says what Focus Guild is before asking for anything,
   and nothing on it greets a first-time visitor as if they had been before.
3. Must: a newcomer can see how to sign up without scrolling at 375 px.
4. Must: the tab title names the screen; axe reports nothing.

### 1. First arrival (Sam)
1. Open the app signed in, with no quests.
2. Must: the first screen says in plain words what to do first (add a quest)
   and the way to do it is visible without scrolling.
3. Must: no word on the first screen needs the reader to already know the
   app (or it explains itself where it appears).
4. Must: nothing on the first screen is an error, a zero-filled dashboard
   or a red mark.

### 1b. The first-open tour (all)
1. Open the app signed in on an account with nothing on it. Must: the tour
   opens by itself over Today, once Today's lists have loaded, on "Where does
   the time go?" with four numbers and their sources.
2. Move the slider. Must: the days, the date and the year of squares agree.
   Pick another world. Must: the whole screen changes, and the app keeps it.
3. Go through the rest: jot two quests, pick energy and time, see the plan, finish
   a two-minute quest. Must: the quests, the energy check, the plan and the XP
   are all there on Today afterwards.
4. Reload half way. Must: it carries on at the same step with the same list.
5. Skip it (the button or Esc). Must: the notice offers Go back, it does not
   return on a reload, and Today's own welcome guide is there instead.
6. Pick "None today", or run it late in the evening. Must: the plan screen
   names the day it shows, and never calls tomorrow today.
7. Open an account that has quests or XP. Must: no tour. "Take the tour
   again" in Settings opens it.

### 2. Jot a quest (Sam, Kai)
1. Type "Call the dentist" in the quick-add box and press Enter.
2. Must: the box is labelled (a screen reader names it), and pressing Enter
   adds it without a mouse.
3. Must: the quest appears in the list within a second, and the box is
   ready for the next one.
4. Must: typing "Write report 2h by fri" shows what the extra words mean
   before it is saved.

### 3. New quest with details (Kai, Ren)
1. Open "New quest" (button, or N).
2. Must: focus moves into the form; Tab stays inside the form; Esc closes it;
   focus returns to the button that opened it.
3. Must: every field has a visible label tied to its input.
4. Fill a title and an estimate, save. Must: the quest is in the list.
5. Must: saving with an empty title says what is missing next to the field.

### 4. Complete a quest (all)
1. Tick a quest.
2. Must: the tick fills at once, an XP message appears and is announced,
   and the quest leaves the active list.
3. Must: the tick control is named with the quest's title ("Complete
   Call the dentist"), not just "button".
4. Must: with reduced motion on, nothing large flies across the screen.

### 5. Not today, edit, delete (Sam, Kai)
1. Open a quest. Must: "Not today" is one action away.
2. Delete it. Must: no browser "Are you sure?" box; an Undo is offered and
   works; Undo is reachable by keyboard.

### 6. Fuel check (Sam)
1. Follow the prompt to the fuel check.
2. Must: it says what it is for in one sentence, the controls are labelled,
   and finishing it returns to where the person was.

### 7. Today's route (Sam, Kai)
1. With a few quests, open Route.
2. Must: the page says what it is (today's plan, in order) and what to do
   next; starting the first stop takes one action.
3. Must: an empty route says how to fill it.

### 8. Find your way around (all)
1. Visit every item in the navigation.
2. Must: each page has one h1 that matches the navigation label, and the tab
   title names the page.
3. Must: the current page is marked for a screen reader (aria-current).
4. Must: a keyboard user can skip past the navigation to the page.

### 9. Keyboard only (Kai)
1. From the top of Today, Tab through the whole page.
2. Must: every focused thing shows a visible focus ring.
3. Must: nothing that can be clicked is unreachable by Tab, and nothing
   unreachable takes focus.
4. Must: single-key shortcuts (N, ?) never fire while typing in a field.
5. Must: every dialog and sheet closes with Esc and gives focus back.

### 10. Screen reader (Ren)
1. Must: the page has landmarks (banner/navigation/main) and a heading
   outline that reads in order.
2. Must: every icon-only button has a name.
3. Must: toasts (XP, Undo, errors) are announced.
4. Must: no automated check (axe) reports a serious or critical problem on
   Today, Quests, Route, Fuel check, Settings, or with the quest editor open.

### 11. Phone, zoom and motion (Sam, Lee)
1. At 375 px wide: Must: no sideways scrolling on any page; every tap target
   is at least 44 px; dialogs open as bottom sheets.
2. At 200 % zoom on a laptop: Must: nothing is cut off or overlaps.
3. With reduced motion: Must: the moving scenery and confetti hold still.
4. Must: text contrast is at least 4.5:1 (3:1 for large text) on the default
   look.

### 12. When something goes wrong (all)
1. Stop the server and reload.
2. Must: the page says what happened in plain words and offers Try again.
3. Must: a failed save puts the screen back and says so.

## Running against a throwaway database

The local server normally talks to the production Neon database. For these
cases use an in-memory Postgres instead, so a fresh member exists and nothing
real is written:

Since 2026-11-14 the scripts are in the repository: `ci/throwaway/` (its
`README.md` has the commands). In short:

1. Once: `cd ci/throwaway && npm ci`.
2. Start the database and leave it running:
   `node db.mjs ../../server/prisma/migrations 54329` (PGlite in memory, every
   migration applied in order, served on that port).
3. Start the server from a checkout with no `server/.env`, with the kit's
   preload, which hands the server a Prisma client on that database before
   `src/db/client.ts` runs, so it never builds its Neon client (and refuses to
   start unless the address is on 127.0.0.1):
   `LOCAL_PG_URL=postgresql://postgres@127.0.0.1:54329/postgres PORT=3091 CLIENT_URL=http://127.0.0.1:5191 npx tsx --import <file URL of ci/throwaway/preload.mjs> src/index.ts`.
4. Start the client with no `.env`: `VITE_API_URL=http://127.0.0.1:3091 npx vite --port 5191 --strictPort`.
5. Restarting the database gives a brand-new member again.

The iOS sign-in check on CI (`client/ios/ci/signin/run.sh`) starts the same
kit on the Mac runner.

## Results

### 2026-11-07, before launch (branch `claude/website-accessibility-usability-1658f6`)
Run against a throwaway database, at 375, 320 and desktop widths, by
keyboard and by script; axe-core 4.10 on all 18 pages and with the quest
editor, the quest sheet and Route's stop card open.

**First run found**, and the change that fixed each:
- No `main` landmark, unnamed duplicate navs, no skip link; focus stayed on a link that had gone after a page change. Now: `<main id="main">`, named navs, a skip link, focus moved to the new page.
- No dialog took focus, kept Tab inside or gave focus back (quest sheet, editor, Dealer's choice, shortcuts help, hour logs, focus timer, level up, command palette, tracker sheet, Route's stop card). Now all use `client/src/lib/useDialog.ts`.
- A quest could not be opened from the keyboard (the row was a click-only `div`). The title is a button now.
- "Not today", a hard UX rule, had no button anywhere (the route and store were still there). It is in the quest sheet again.
- A brand-new member saw a greeting, three prompts with no order (plot an empty route, a "fuel check", a jot box) and a panel of zeros. Now a three-step guide that ticks itself, with the jot box inside step 1, and no zero-filled numbers until the first XP.
- The jot box dropped focus after every Enter (it was disabled while saving).
- The editor's fields were not tied to their labels (5 of 7), choice buttons had no pressed state, and an empty title gave a disabled button with no reason. Now labelled, pressed states, and "Give the quest a name first."
- Settings: 5 switches, 10 number and slider fields and 2 menus had no name.
- Fuel check had no way out but Save, and its slider had no label.
- Text below 4.5:1: locked trophies and unreached ranks (dimmed to 40 %), a rank colour used as text.
- Route had two h1s, a `<time>` with a forbidden `aria-label`, a menu without `aria-expanded` that did not close on Esc, and a link that reloaded the whole app.
- A bare "3.0" on every quest row; dates as "11/13/2026". The score is in the sheet as "Priority"; dates read "Fri, Nov 13".
- "Done today" turned over at UTC midnight (mid-afternoon in America).
- Server: `POST /quests/:id/complete` and `complete-daily` completed anyone's quest; `POST /users` skipped auth and returned any member's whole record (with the calendar token and token hash) for a Clerk id. Fixed; user responses no longer carry those two fields.

**Second run:** cases 1 to 11 pass. axe reports nothing on any page except
contrast on elements caught mid-fade: the in-app browser runs no animation
frames while its pane is hidden, so framer-motion exits and CSS transitions
freeze (rows that left stay on screen, a button stays at 50 %). Those were
checked by reading computed styles and the app's own store, not by eye.

**Not checked:** a real screen reader (NVDA / VoiceOver), a real phone,
reduced motion in a browser (checked in code: `MotionConfig
reducedMotion="user"`, confetti hidden, the scenes already hold still),
case 12 (server down), the Clerk sign-in screen, and 200 % zoom on a real
laptop (320 px reflow was checked instead).

### 2026-11-08, improvement loop (same branch)
One fix per round, each verified (client build with typecheck, tests, lint,
the browser pane) and committed on its own.
- **Round 1, case 0:** the signed-out screen said only "Sign in to enter the guild." and Clerk's card greeted everyone with "Welcome back!". Now a one-line pitch and three plain lines (jot, the day in order, XP) beside the card on a wide screen and above it on a phone; Clerk's subtitle reads "First time here? Choose Sign up at the bottom."; the screen is a `main` with the tab title "Sign in · Focus Guild"; "Loading auth…" became "Opening the guild…". Checked with the dev Clerk key at 375 px (Sign up visible without scrolling) and 1280 px; axe clean. Clerk's card brings its own h1, so the screen has two (ours is the app's name).
- **Round 2, case 12:** stopped the API mid-session. Jot, tick, delete and Journal already failed well (text kept, tick undone, "Nothing was removed"). Broken: opening Mileage while offline replaced the whole app with "Can't reach the Guild" (a background XP refresh set the app-wide error), and that screen's Try again did nothing because the member was already loaded, so only a reload got out; Settings sat on a skeleton forever; Route and Expeditions printed "TypeError: Failed to fetch"; a failed fuel check save said nothing. Now: a failed refresh keeps the page; Try again always clears the error; network failures read "Can't reach the Guild right now. Check your connection, then try again." (`ConnectionError` in `lib/api.ts`, also for a proxy's non-JSON error page); Settings, Route and Expeditions say what did not load with a Try again; the error screen is a `main` with its own tab title and is announced; failed saves on Settings and Fuel check raise an error toast and keep the answers. Checked by stopping and restarting the local API, cold reload and mid-session.
- **Round 3, case 11.2 (200 % zoom):** emulated as a 640 × 400 window (a 1280 × 800 laptop at 200 %), where the top bar (53 px) and tab bar (64 px) leave 283 px of page. Tabbing through Today, 4 of 14 controls landed under the tab bar, and in the quest editor 13 of 38 fields landed under its sticky Add/Cancel footer (WCAG 2.4.11). The shortcuts help was 469 px tall, centred, so its title and last rows were cut off with no scroll; the focus timer and level-up screens had the same centring without a scroll. Now `#root` (the page's scroller, not `html`) has `scroll-padding` for both bars below `lg`; the editor has `scroll-pb-20`; shortcuts help and Dealer's choice cap at the window height and scroll; the focus timer and level-up use `justify-center-safe` with `overflow-y-auto`. After: 0 hidden on Today, Quests, Route, Settings and Mileage; 0 fields hidden in the editor; shortcuts help 368 px, scrolling. (Measured by focusing each control in turn; the hidden pane freezes entry animations, so dialog positions were read with their transforms taken out.)
- **Round 4, a regression sweep, then Sam's first completion:** axe was clean on all ten pages at 375 px with no sideways scroll. Ticking the very first quest earned no trophy: the server only unlocks trophies that have a row in `achievements`, and rows come only from `npm run db:seed`, so a trophy added after the last seed (or a database never seeded) silently never unlocks. On the next tick three arrived at once, two of them false: Zero Overdue Week ("Ended a full week with no overdue quests", +200 XP) for an account a few minutes old, and Night Owl at 8:15 pm in Los Angeles, because the server read the hour in UTC. Now the unlocker creates a missing trophy row from its definition when it is first earned; the week counts the account's age (capped at 7); complete, complete-daily and the spin send `?tz=` and Night Owl and Early Bird are judged on the member's clock. New `server/src/lib/achievements.test.ts`. Checked on a fresh, unseeded database: the first tick earns First Steps, and only that.
- **Round 5, Sam in the evening (case 7):** at 8:20 pm, with three quests, Today said "Plot today's route / Put your 3 quests in order for today"; the Route then said "No work planned today… Nothing planned for this day. Pick another day, or reroute from the menu." The planner had put all three on Monday (the working day was over) and nothing said so. With nothing left on the list, Today pointed at the Route ("Open the Route to plot the day"), which had nothing to plot. Now the Route's empty day says "Nothing more planned today. Your next stop is tomorrow at 9:00 AM. The planner only fills your working hours, which you can change in Settings." with a Show Monday button; Today's card says "Nothing more planned today / Next stop tomorrow at 9:00 AM: Laundry", reads "Plot your route / Put your 3 quests in order, each with a time" (no "for today" it cannot keep), and is not shown when the list is empty (the jot box is right below). New `formatDayAndTime` with tests.
- **Round 6, a tick on Today, then the Route:** after ticking Laundry on Today, Today still said "Next stop tomorrow at 9:00 AM: Laundry" and the Route still listed Laundry at 9:00 as On time. Today never re-plans (it only shows the saved plan) and the Route re-planned only on a new day. Now Today's card skips any stop whose quest is done (the store's completed list, or the plan's own copy saying COMPLETE), and the Route re-plans on arrival when the plan holds a finished quest (the plan carries each quest's current row). Checked: the card moved to Email Sam; Monday's route lost Laundry and kept the other two; a second visit does not re-plan again.
- **Round 7, Kai and Ren on the Route (cases 9 and 10):** every control is reachable, but the focus ring on a stop was cut off on three sides by the board's `overflow-hidden` box, so Kai could not see which stop had focus; and on a wide screen each stop was a `role="button"` with a Remove button inside it (axe: serious `nested-interactive`, missed before because the earlier sweeps ran at phone width, where Remove is hidden, or on a day with no stops). Day chips read "MON 9 1.3h". Now a full-row layer opens the stop and is named with the row as a sentence ("9:30 AM, 15m: Email Sam (Deep work, …). On time."), the visible columns are hidden from screen readers, Remove sits beside it ("Remove Email Sam from the route"), and the ring is drawn inside the row with a new `.focus-inset` class (a `focus-visible:` utility cannot override the unlayered global rule). Chips say "Monday, November 9: 1h 15m planned". Checked: ring unclipped, Tab goes row → Remove, Enter opens the card, Esc returns to the row, clicks on the title and on the X land on the right control, axe clean at 1280 px.
- **Round 8, axe at 1280 px on all 18 pages and every dialog** (round 7 showed a phone-width sweep can miss what only a wide screen shows): pages, quest editor (advanced open), quest sheet, shortcuts help and Dealer's choice clean. Found: Expeditions' "Add your first item" sheet had two fields and two menus with no name (axe: critical `label`, `select-name`); the shared tracker `Label` was a `<span>` tied to nothing. And the command palette passed axe but said nothing to a screen reader while the arrows moved its highlight, and its input took focus on a 20 ms timer, so letters typed straight after Ctrl+K were lost. Now `Label` is a `<label>` with `htmlFor`, wired to every field of the item sheet (CAS dates and hours too), the reflection sheet, the calendar form and the markdown export; the palette is a combobox (`aria-activedescendant` on a listbox of options, the current one `aria-selected`, kept in view, "No matching command." announced) and its input uses `autoFocus`. Checked: Ctrl+K then "rou" straight away keeps all three letters; two Down presses select "Go to Today"; the item sheet's ten fields all have names; axe clean.
- **Round 9, contrast in every look, then Dealer's choice:** axe's contrast check on Today, Quests, Route, Settings, Mileage and Trophies in all seven lines (`?line=night|deep|dispatch|orbital|sleeper|spire|star`) found nothing, with nothing left unmeasured over the scene windows; the Stash and Decisions forms in Expeditions were also clean. One thing found on the way (noted in round 4): spinning Dealer's choice ran the whole trophy check as if the quest the wheel landed on had just been finished, so a spin could award Brain Drain (a mental-load-9 quest), Marathon (a 2-hour quest) or Night Owl without finishing anything. Now the spin passes `only: ['chaos-agent']`. Checked over the API: ten spins landed on a 2.5-hour, mental-load-9 quest five times and earned nothing until Chaos Agent on the tenth.

### 2026-11-11, a director and coders (branch `improve-loop`)
Run on a throwaway database as a student with fourteen quests (deadlines
through the week, two rounds, a quest with steps, an hour log, one quest two
days late), at 1280 and 375 px, between 6:50 and 8:10 pm with working hours
of 9 to 6. What was found, by case, and the change that fixed each:
- **Case 2 and 7, a deadline that contradicted itself:** a quest due at 9 pm read "due tomorrow" in its row beside the status "Due today" (the label counted 24-hour periods), and one due Friday night read "due in 3d" on Wednesday. Rows now say "due today 9:00 PM", "due tomorrow 8:30 AM", "due Fri"; the quest sheet gives the exact date.
- **Case 3, the editor:** deadline and estimate were below the fold, under three checkboxes. The first screen is now title, deadline (with Today), how long (15m, 30m, 1h, 2h), priority; the rest is under "More options". A date picked there was the START of that day (a quest "due tomorrow" read late all of tomorrow): it is the end of the day now.
- **Case 4, a mis-tap:** a tick could not be taken back. The XP toast carries Undo, for quests and rounds; checked: XP 71 back to 70, streak and multiplier unchanged, the row back, a round tickable again.
- **Case 4, rounds in the evening (found in the code, confirmed on the database):** "today" was the UTC date, so in Pacific time a round ticked after 4 pm was filed under tomorrow and read as done the next morning. With a tick and a fuel check planted as the old server would have written them "yesterday evening": neither reads as today's, today's tick succeeds, a second is refused.
- **Case 5 and 7, starting:** only a quest in today's plan could be started, and a running timer was invisible off Today and the Route. Start is on every quest's sheet; a chip shows the quest and the time left on every page; completing from the timer on Mileage worked (+22 XP, chip gone).
- **Case 7, after hours:** the Route said nothing more was planned and pointed at Settings while a 10-minute quest was due at 9 pm. Both empty states now offer 30 min / 1 hour / 2 hours. The first press showed a planner bug (the time went to a quest due in two days and the email was called impossible); after the fix the same press plans the email first and reports only the quest that truly cannot be done.
- **Case 8 and 10, names:** every quest row's buttons were "Edit quest" / "Delete quest", every Settings tip "What does this do?", a round's tick "Mark done". Each carries its subject now.
- **Case 11, touch targets:** text buttons were 32 to 36px tall and tapped at that size (this case's "at least 44 px" had been checked only for icon buttons). They are tapped as 44px or more now; the reflection card's 22px faces are icon buttons.
- **Words:** "1 stragglers", "Done" where the app says Complete, "overdue … Rescue it" in a Route note, a programmer's example in the reflection box.

**Checked by hand-written script, not axe** (loading axe from a CDN was not
permitted in that session, and it is not a project dependency): on Today,
Quests, Route, Settings, Stragglers and the importer, at both widths: one h1,
no unnamed control, no control inside another, no duplicate id, no dangling
`aria-labelledby` / `aria-describedby`, no sideways scroll.

**Not checked:** axe (rerun it before a release), contrast, a real screen
reader, a real phone, reduced motion, 200 % zoom after these changes, and
every look other than the default Night Line.
