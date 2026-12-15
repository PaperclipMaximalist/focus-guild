# 1. Sorting the places we contact

Every organization on the tracker gets four labels and a score. The labels
decide which pitch, which ask and which email template it gets; the score
decides when it is contacted. The Researcher agent fills these in; Alex can
change any of them in the Sheet.

## Label 1: Category (who they are)

| Code | Category | Examples on the tracker | Usual ask |
|---|---|---|---|
| `HOME` | Alex's own school and people he knows | counsellor, learning-support teacher, IB coordinator, clubs, IB cohort, friends | Testers, a demo slot |
| `HS` | Other high schools (IB, AP, big Grade 11–12 cohorts) | Churchill, Carson Graham, Johnston Heights | A student club or the IB coordinator passes on a sign-up |
| `CLUB` | Student-run clubs at colleges and universities (ADHD, neurodivergent, disability) | SFU DNA, York ADHDers, UofT ADHD Students' Association, NeuroMinds | Testers, a post in their Discord |
| `CAMPUS` | Staff-run campus services (accessibility, counselling, learning strategists) | UBC Counselling ADHD group | Advice, never recruiting |
| `LOCAL` | Local ADHD and neurodivergence nonprofits and peer groups | LDS, ADHD Social Hub, ADHD Advocacy Society of BC, Island ADHD | Testers, 5 minutes at a meeting |
| `NAT` | National and international charities and federations | CADDAC, CHADD, ADHD UK, ADHD Europe | Advice now; listing or partnership only after results |
| `ONLINE` | Online communities with rules (subreddits, Discords, forums) | r/IBO, r/ADHD_college | A post that follows the rules, written as a builder asking for feedback |
| `PRO` | Professionals: ADHD coaches, tutors, clinicians, researchers | ACO coach directory, UBC PEARL Lab, CanLearn | A trial with willing clients, or 15 minutes of advice on design and measurement |
| `PARENT` | Parent networks (PACs, parent support groups) | RDPAC, FamilySmart | Later: parents approve teen testers, so they matter once the privacy note is out |
| `MEDIA` | Creators, newsletters, podcasts, YouTube | How to ADHD | Growth stage only. A cold ask now is ignored and burns the contact |

## Label 2: Gatekeeper (who has to say yes)

This changes the tone more than the category does.

- **Peer**: a student or volunteer much like Alex. Can say yes alone, often in a
  day. Write like one student to another: short, casual, honest.
- **Staff**: a teacher, counsellor, coordinator or program lead. Says yes when it
  clearly helps their students and costs them nothing. Expect "I need to check
  with…". Write politely, lead with the student benefit, offer the privacy note
  and the parent description up front.
- **Institution**: a charity's head office, a district, a hospital program. Has
  policies against endorsing products. Ask for advice or a referral, never
  promotion. Slow; needs proof.

## Label 3: Ask (one per email)

| Code | Ask | When |
|---|---|---|
| `T` | Share a tester sign-up / be a tester | Peers, clubs, local groups, Alex's own school |
| `D` | 5 minutes at a meeting to show it | Clubs, local groups, school clubs |
| `F` | 15 minutes of feedback or advice | Staff, professionals, researchers, institutions |
| `R` | "Who else should I talk to?" | Any reply that is a no; institutions |
| `L` | A listing, partnership or newsletter mention | Only after the readiness gate G3 |

Never two asks in one email. A second ask goes in the reply after a yes.

## Label 4: Readiness gate (what we must have before we write)

| Gate | What has to exist | Who can be contacted |
|---|---|---|
| `G0` | Only the app | People who know Alex; advice asks to researchers and professionals |
| `G1` | A way to sign up, the plain privacy note, a short description for parents | Anyone whose audience includes under-19s: schools, school clubs, youth groups, local groups with teens |
| `G2` | First results: at least 10 testers through a week, a day-7 number, two or three anonymous quotes | National charities (advice asks), coaches' networks, more schools |
| `G3` | A track record: 50+ members, a month of retention, the App Store listing | Listings, partnerships, media, creators |

**Where we are on 2026-12-15:** G0 is met. G1 is close but not met: the privacy
page exists (`client/public/privacy.html`) but `docs/PRIVACY_DATA_MAP.md` still
has UNKNOWN rows, there is no sign-up page and no parent description. Until G1
is met, emails use the **reply-to-join** ask ("reply and I'll send you the
link"), which needs no sign-up page and is the easier yes anyway.
Reply-to-join stands in for the sign-up page only: the parent description
(in the pitch kit) and the privacy note must be ready before anything reaches
an audience that is mostly under 19 (`HS`, `HOME` staff, r/IBO).

## The score (0–12)

The Researcher scores each organization out of 12 from four parts, 0–3 each:

- **Fit**: how close their people are to the first users (students with ADHD = 3,
  students or adults with ADHD = 2, neurodivergent in general = 2, parents or
  professionals = 1).
- **Reach**: how many testers could plausibly come from one yes (one person = 0,
  a club of 20 = 2, a community of hundreds that actually reads posts = 3). For an
  advice ask (`F`), how much the advice could change what we do instead.
- **Reply odds**: how likely a reply is (peer-run, local, active this term, a
  named person to write to, any personal tie = higher; a generic info@ inbox at
  a national office = 0).
- **Readiness**: is the gate met? Met = 3; met for now through reply-to-join
  and the privacy page as it stands = 2; one step away = 1; far = 0. When G1 is
  fully met, every G1 row goes from 2 to 3.

**Wave** comes from the score: 10–12 = **Wave 1** (now), 7–9 = **Wave 2**
(after the first replies), 0–6 = **Wave 3** (after results). An organization with
a rule against what we would ask (r/ADHD's Rule 8) is marked **Don't** whatever
it scores.

## Status (one per organization, kept in the Sheet)

`New` → `Researched` → `Drafted` → `Sent` → `Nudged 1` → `Nudged 2` →
`Replied` → `In talks` → `Testers in` → one of `Closed: helped`,
`Closed: referred` (they pointed us elsewhere),
`Closed: not now` (with a revisit date), `Closed: no`, `Closed: no answer`,
`Do not contact`.

`Do not contact` is permanent: anyone who asks not to hear from us again gets it
the same day, and no agent ever drafts to them again.
