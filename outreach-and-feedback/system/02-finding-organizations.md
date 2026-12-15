# 2. Finding more organizations

The tracker has 52 organizations. Most cold emails get no answer (about 1 in
20 gets a reply across all cold email; peer groups do much better), so the list
has to keep growing. The Researcher agent runs this playbook in **scout mode**;
Alex can run it by hand the same way.

## The rule for what goes on the list

An organization is added only if all five are true:

1. **Its people are our people**: students, people with ADHD or other
   neurodivergence, or the people who help them plan (coaches, learning
   support).
2. **It is active**: something posted, an event held or a page updated in the
   last 6 months. Write the date checked in `Last checked active`.
3. **There is a route in**: a published email, a contact form, a club inbox, a
   modmail, an organizer on Meetup, or a meeting Alex can walk into. Personal
   email addresses found anywhere other than the organization's own page are
   never used.
4. **Its rules allow the ask**: read the rules page, the "about" text or the
   pinned post. A community that bans recruiting is added as `Don't` so nobody
   tries it later.
5. **It is not already on the list** under another name (match on website
   domain first, then name).

## Where to look, by category

Work outward from Alex: his own school, then Metro Vancouver, then BC, then
Canada, then the English-speaking world. Closer means more replies.

| Category | Where to look | Search strings that work |
|---|---|---|
| `HOME` | Ask in person: counsellors, the learning-support teacher, the IB coordinator, club sponsors | (none: in person) |
| `HS` | The IB's "find an IB World School" search (filter: British Columbia, Diploma); district websites (SD36, SD38, SD39, SD41, SD43, SD44, SD45); school Instagram accounts for clubs | `"IB World School" British Columbia secondary`, `site:instagram.com "mental health club" secondary Vancouver` |
| `CLUB` | Student union club directories (AMS UBC, SFSS SFU, KPU, Douglas, Langara, BCIT, UVic, then Ontario campuses); campus accessibility newsletters; Instagram bios | `"ADHD club" university`, `"neurodiversity" "student club" site:ca`, `"neurodivergent students" Discord university` |
| `CAMPUS` | Centres for Accessibility and learning-strategist pages at each campus | `"learning strategist" ADHD site:ca`, `"ADHD" workshop "centre for accessibility"` |
| `LOCAL` | Meetup ("ADHD", "neurodivergent", within 50 km); Eventbrite ADHD events; the CADDAC resource navigator; LDS and FamilySmart partner lists; library event calendars | `ADHD support group Vancouver`, `adult ADHD peer support BC`, `neurodivergent meetup Burnaby` |
| `NAT` | CADDAC, CADDRA, LDAC chapter pages; CHADD chapters; ADHD Europe's member list (each national association) | `national ADHD association`, `"ADHD" charity "support groups" online` |
| `ONLINE` | Subreddits linked from r/IBO, r/ADHD_college and r/studytips sidebars; Discord server lists (search "ADHD", "IB", "study"); study-with-me communities | `"ADHD" Discord server study`, `subreddit IB students study` |
| `PRO` | ACO and ADDA coach directories (Canada filter first); CADDRA member clinics; university labs that study ADHD, executive function or youth technology | `"ADHD coach" Vancouver`, `"executive function" coaching students BC`, `ADHD lab psychology university Canada` |
| `PARENT` | School PAC pages; parent groups that LDS, FamilySmart and CADDAC list | `parent support group ADHD BC` |
| `MEDIA` | Only at gate G3. ADHD newsletters, podcasts and YouTube channels that review tools | (later) |

## Snowballing: the best source

Every conversation is a source. The Responder agent always asks for a referral
on a "no" or a "not us" ("Is there a group you'd point me to instead?"), and
the Researcher adds any group named in a reply. Groups found this way start
with a +1 on Reply odds, because Alex can open with "X suggested I write to
you".

## How much, how often

- **Scout run**: once a week, or whenever fewer than 10 organizations are
  `Researched` and waiting. Add 10–15 per run. More than that and research
  quality drops.
- **Retire stale rows**: on each run, any `New` row older than 60 days that
  still has no route in, or that shows no activity, goes to `Closed: no` with a
  note, so the list stays honest.
- New rows go into the Sheet's **Orgs** tab with status `New` and the `Source`
  column filled in (search string, directory, or "referred by row 14").

## What the scout never does

- No buying or scraping email lists. No guessing addresses (`firstname@…`).
- No adding individuals as organizations. A coach or a researcher is added by
  their public professional page, with their published contact only.
- No private Facebook groups or Discords that need an invite: note them for
  Alex to join himself, as himself.
