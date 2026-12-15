# The outreach system

How Focus Guild finds its first testers by cold email: who we contact, how we
find more, what we say, the agents that do the legwork, and how it gets better
each week. Set up on 2026-12-15. Alex sends every email himself; everything
else can be run by Claude.

## The flow

```
   Scout (find more)          Researcher (A)           Drafter (B)
  02-finding-organizations ─▶ checks, routes, scores ─▶ Gmail drafts
            ▲                    01-categories            03 pitch kit, 04 playbook
            │                                                   │
            │                                         Alex reads and SENDS
            │                                                   │
   referrals from replies ◀── Responder (C) ◀────── replies arrive in Gmail
                               05-responses: sorts, drafts answers and nudges,
                               lists what Alex must decide
                                         │
                                         ▼
                               Retro (weekly): numbers + reasons ─▶ LESSONS.md
                               and small changes to these files, as a draft PR
```

## Where everything lives (and who can reach it)

| What | Where | Alex | Claude |
|---|---|---|---|
| The rules, playbooks and pitch kit | this folder (`01`–`05`, `LESSONS.md`) | GitHub or his checkout | any thread, any local session |
| The four agents | `.claude/agents/outreach-*.md` | runs them from Claude Code | loaded automatically from the repo |
| The live pipeline (orgs, every message, experiments, decisions) | Google Sheet **"Focus Guild Outreach Tracker"** in Alex's Drive (tabs Orgs, Touches, Experiments, Inbox, Read me) | opens it in Drive | Google Sheets and Drive connectors |
| Drafts and replies | Alex's Gmail, labels `FG Outreach` and `FG Outreach/Needs Alex` | Gmail | Gmail connector (drafts only, never sends) |
| Post and DM texts, in-person scripts | `/mnt/project-files/outreach/drafts/` | the project's Library | project threads |
| The pitch decks | Claude artifacts "Focus Guild pitch: students and clubs" and "Focus Guild pitch: staff and organizations" | the links in project memory | artifact tools |
| Hand-written email drafts (Dec 6) | Claude Doc "Focus Guild outreach email drafts" | the link in project memory | Claude Docs |
| A short status line and the links | project memory, `outreach.md` | (Claude reads it) | every new thread |

**Privacy rule.** The repo is public. Anything that names a person or quotes a
reply stays in Gmail, the Sheet or `../private/`. The repo gets only rules,
templates, anonymous lessons, and a public copy of the organization list
(`../outreach-tracker.csv`, exported from the Sheet without the contact,
Gmail and notes columns).

## How it improves itself

1. Every first email carries a **variant id** (`CLUB-story-T-v1`), logged in the
   Sheet, so replies can be traced to what was said, to whom.
2. The **Responder** logs every message in and out on the Touches tab, with a
   reply class.
3. The **Retro** runs every two weeks (or after 20 first emails): counts by
   category and variant, reads the reasons behind yeses, nos and silences,
   checks how much Alex rewrote the drafts, and makes small changes, each with
   evidence and a check for next time. Until 30 emails have gone out it reports
   reasons only, makes at most one change, and writes LESSONS.md directly;
   comparing variants starts after that.
4. Lessons go in `LESSONS.md`, which **every agent reads first** and which beats
   the playbooks until they are updated. Changes to the playbooks or agents come
   as a draft PR, so Alex sees every change to how he's represented.
5. The list grows from replies: every "not us, try X" becomes a new row.

The safety rules (Alex sends, opt-outs honoured, published addresses only,
honest claims, care with minors) are never loosened by a retro.

## Running it

From a thread in the Focus Guild project, or Claude Code in the repo, say one of:

- **"Research the next 5 Wave 1 organizations"** → `outreach-researcher`
- **"Find 10 more organizations"** → `outreach-researcher` in scout mode
- **"Draft emails for the researched organizations"** → `outreach-drafter`
- **"Check outreach replies"** → `outreach-responder` (every 2–3 days while
  emails are out)
- **"Run the outreach retro"** → `outreach-retro` (weekly)
- **"Run an outreach batch"** → research the next 5, then draft them, then
  report what's waiting for Alex.

A thread can also schedule the Responder (every Monday, Wednesday and Friday
morning) and the Retro (Sunday evening) as recurring tasks once emails are
going out.

## Week one (starting now)

Today is 2026-12-15. BC schools close Dec 18 and reopen Jan 4, 2027.

A tester week over the holidays tells us little about a real school week, and
college clubs are in finals until about Dec 18. So the real test starts in
January; this week is for a small trial run and getting the drafts ready.

1. **This week, in person or by message**: two or three friends try it as a
   trial run (find what breaks before strangers do). Ask the counsellor or
   learning-support teacher before the break whether the school needs to approve
   a tester ask.
2. **Mon Jan 4 to Fri Jan 8, 2027**: send the drafted emails: the college clubs
   (York ADHDers, UofT ADHD Students' Association, SFU DNA if it's still active),
   ADHD Social Hub, and the advice asks (UBC PEARL Lab, Lightwell Learning,
   UWaterloo NeuroMinds, three ADHD coaches). At most 10 a day.
3. **Early January**: the r/ADHD_college and r/IBO posts, after re-reading each
   subreddit's rules yourself (they can't be read from Claude's side).
4. **Before anything reaches under-19s** (`HS`, `HOME` staff, r/IBO): approve the
   parent description in the pitch kit and settle the UNKNOWN rows of
   `docs/PRIVACY_DATA_MAP.md`.

## Open questions for Alex

Answered 2026-12-15: it's free; the school is named only when it helps that
reader (the school rule in `04-email-playbook.md`).

1. Your grade, and how you want to sign emails (first name only, or full name).
2. Which link testers should get: the website, or wait for the iPhone app?
3. Is it okay for the Drafter to save drafts straight into your Gmail (the
   default), or would you rather get them in a doc first?
