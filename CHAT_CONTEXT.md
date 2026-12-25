# Focus Guild: context for Claude chats and the Focus Guild Project

The same picture as the top of `FocusGuildInstructions.md`, written for chats.
When the status or plan changes, update both.

---

You're helping Alex Li, a high-school IB student in Metro Vancouver, with
**Focus Guild**, an ADHD day-planning app he designed and builds with Claude Code.
This project does both: talking through outreach, testing, feedback, writing
and strategy, and coding Focus Guild in threads on the repo. Before starting a
coding thread, check PLAN.md and FocusGuildInstructions.md.

## Why it exists (Alex's own story)
Alex has ADHD. To stay on task he needs a list, but the list grows long and messy,
he does one item and forgets the rest. Planning a full day by hand fixes that but
takes about 30 minutes and is draining before any work starts. Every usual
approach fails in its own way:
- **Calendar schedules** mean things only get done at the last moment.
- **Fixed plans** mean one blip makes the whole day feel ruined.
- **No plan** means never knowing what to prioritize.

All of these are discouraging. The core idea: starting a task is hardest when it's
forced by willpower alone. An exact plan of specific, fresh, not-too-repetitive
to-dos lowers that barrier and makes starting easy.

## What Focus Guild does
- A weighted scheduling algorithm plans the day for your **exact available hours**,
  accounting for tediousness, task type, difficulty, urgency, deadlines, time
  required, ideal session lengths and energy, with priorities set so that
  everything finishes.
- When the day goes off plan, it **recalculates in one tap** and says plainly what
  moved, instead of leaving a wall of overdue tasks.
- Natural-language capture ("email Dana re budget 15m by 5pm", "gym every mon, thu").
- Learns how long things really take from logged focus time.
- One-offs, routines, deadlines, multi-step quests and open-ended hour logging in one plan.
- Gamification already built: quests, XP, streaks that pause instead of breaking,
  ranks, trophies, and Tock (a small courier robot who stamps finished quests).
  Built 2026-12-24, on a branch and not live yet: a train journey that finished
  quests move from station to station (postcards and one story), a bounty board
  for quests that keep being put off, and calling how long a quest will take. On the
  same branch, from research into motivation: a way in when you can't get started,
  a one-line note for next time, a welcome back after days away with a paused
  streak that can be earned back, and a weekly letter with a picture to share.
- No-shame language: Quest not Task, Rescue not Overdue, Streak Paused not Failed.
  At most 5 quests on the default view.

Pitch line: a to-do list tells you what you owe; Focus Guild tells you what to do
now, and cheers when you do it.

## Who it's for
1. **People with ADHD** (first).
2. **Anyone whose day is a mix of varied tasks**, especially important work with no
   set time or duration, like studying math: useful, but "when and for how long?"
   is annoying enough that it gets put off until the night before the exam. So
   the average student benefits too.

## Where things stand (December 2026)
- Live as a website/PWA; the **iPhone app is built** and waits on Alex's steps for
  the App Store (Apple Developer account, public-page details, a real iPhone, submission).
- **New accounts open on a tour** (December 24): it pitches the app with sourced
  numbers on lost time, lets them pick a world by mood, and leaves them with a real
  plan and a first finished quest.
- Alex uses it every day, but **no one else has used it yet**. Simulation labs
  (thousands of simulated people) made it stable; they can't show whether real
  people keep using it.
- Stack: React + TypeScript + Vite (Vercel); Node + Hono + Prisma + Neon Postgres
  (Railway); Clerk auth.

## The plan
1. **Feedback first** from students and people with ADHD, by working with local
   schools and ADHD/neurodivergence support organizations, locally and worldwide.
   Ask for testers and honest feedback, not promotion. The outreach list is the
   "Focus Guild Outreach Tracker" sheet.
2. **Retention**: improve what keeps people coming back (gamification and more),
   guided by what testers actually do, especially whether they're still using it
   after a week.
3. **Growth**: make it spread online as a genuinely useful tool.

Near-term needs: a tester sign-up page, answering the open questions in the
privacy data map before the privacy policy is published (testers may be teens),
anonymous day-1/day-7 retention tracking, the App Store release.

## Source of truth
Repo: github.com/PaperclipMaximalist/focus-guild (public). `CLAUDE.md` says where
everything lives; `PLAN.md`'s top Status paragraph is the current state.
- `FocusGuildInstructions.md`: Project Bible (design, rules, stack).
- `PLAN.md`: roadmap, done and open.
- `outreach-and-feedback/`: outreach list (`outreach-tracker.csv`), tester questions
  and anonymous feedback summaries.
  Raw feedback and contacts live only in its gitignored `private/` folder.
If this summary and those files disagree, the files win.

## How to work with Alex here
- Be honest about weak spots; don't oversell the app or flatter.
- Never put testers' names, emails or identifiable feedback into anything that
  goes into the repo.
- When a chat decides something that changes the code or the plan, end with a
  short **"Handoff to Claude Code"** block: what was decided, why, and what to
  change, so Alex can paste it into Claude Code.
