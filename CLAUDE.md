# Focus Guild: start here

## Where to look, in this order
1. `FocusGuildInstructions.md`: the Project Bible. Why the app exists, who it is
   for, the plan, and every design rule. It is loaded in full below.
2. `PLAN.md`: the newest dated **Status** paragraph at the top says what `main`
   holds right now and what is open.
3. The hand-off for the run you are continuing. Each run keeps one, and every
   restart reads it first:
   - `docs/live-fix/PROGRESS.md`: the audit-and-fix rounds (from 2026-12-03)
   - `docs/LOOP_HANDOFF.md` and `docs/LOOP_GRAPH.md`: how loops are run; the iPhone app
   - `docs/IOS_*.md`: the App Store release
4. `WORKLOG.md`: history with hours. Add to it; never rewrite it.
5. `docs/PRIVACY_DATA_MAP.md`: what data the app keeps (the evidence behind
   `client/public/privacy.html`).
6. `outreach-and-feedback/`: the outreach list, tester questions and anonymous
   feedback summaries. `outreach-and-feedback/system/README.md` is the outreach
   system (playbooks, lessons, and the agents in `.claude/agents/outreach-*.md`).
7. `CHAT_CONTEXT.md`: the same picture written for Claude chats and the
   Focus Guild Project.

@FocusGuildInstructions.md

## Working rules
- `main` is production and auto-deploys (Vercel and Railway). Deploy only at
  the owner's word.
- On the owner's PC, work happens on branches in `.claude/worktrees/`. The
  checkout at the repository root is an old branch (`presets-and-chronicle`,
  October 2026): do not build on it.
- When a run ends or the status changes, update `PLAN.md`'s status and the
  run's hand-off file. If the stage or the plan changed, also update the top
  of `FocusGuildInstructions.md` and `CHAT_CONTEXT.md`.
- Never commit `.env` files, keys, or anything in `outreach-and-feedback/private/`.
  The repository is public.
