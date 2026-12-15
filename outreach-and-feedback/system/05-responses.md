# 5. Handling replies

The Responder agent reads every reply in Gmail, sorts it into one of the
classes below, updates the Sheet, and drafts the next message for Alex to send.
Anything marked **Alex decides** goes on the Sheet's **Inbox** tab and in the
run summary, with no draft sent on its own.

## Reply classes

| Class | What it looks like | What happens | How fast |
|---|---|---|---|
| `YES` | "Sure, send it over", "we'd love a demo" | Draft the thank-you and the next step (link, privacy note, parent description, a meeting time). Status `In talks`. | Same or next day |
| `QUESTION` | "What data do you collect?", "Is it free?" | Draft the answer from the pitch kit's doubts table. If no answer exists there, **Alex decides**. | Next day |
| `PROCESS` | "You'll need the principal's approval", "fill in our research form" | List the steps on the Inbox tab; draft a reply that says yes to the process. **Alex decides** before any form is filled in. | Within 2 days |
| `REFERRAL` | "Not us, but try X" | Thank them; Researcher adds X with `Source: referred by [row]`. Status `Closed: helped`. | Next day |
| `NOT_NOW` | "Ask again after exams / in the spring" | Thank them, confirm the month. Status `Closed: not now` with the revisit date. | Next day |
| `NO` | "We don't do this" | One-line thanks, and a referral ask if it fits. Status `Closed: no`. | Within 2 days |
| `OPT_OUT` | "Please don't email me again" | No reply, or a one-line "Understood, I won't write again." Status `Do not contact`, today. | Same day |
| `AUTO` | Out of office, "this inbox isn't monitored" | Move the next nudge to their return date, or look for another route (Researcher). | Same run |
| `BOUNCE` | Address doesn't exist | Researcher finds another route; if none, `Closed: no`. | Same run |
| `TESTER` | An individual writes "I'd like to try it" | Draft the welcome: link, privacy note, "if you're under 19, please check with a parent first", what the week looks like. Their details go only in the private folder, never the Sheet's public columns or the repo. | Same or next day |
| `SENSITIVE` | Upset, personal health details, a minor sharing a lot, a complaint, anything legal, the press | **Alex decides.** No draft beyond a holding line if Alex asks for one. | Flag same run |
| `NO_REPLY` | Nothing after 5 / 7 business days | Draft nudge 1 / nudge 2 per the email playbook. | On schedule |

## After a YES: turning interest into testers

1. Send what they asked for, and nothing else, in the same thread.
2. For a group: offer two concrete options (5 minutes at a meeting on one of two
   dates, or a short post Alex writes for their channel).
3. For each tester: a welcome on day 0, a check-in on day 1 ("did it plan your
   first day okay?"), the five questions in `../tester-questions.md` on day 7.
4. Thank the organization when their testers finish, with a two-line summary of
   what was learned (anonymous). This is also what earns the next ask.
5. Record the count (`Testers in`) on the Sheet. Only numbers and anonymous
   summaries go further than the Sheet.

## Writing the reply

Same voice as the first email: short, warm, plain, from Alex. Answer exactly
what was asked. Never paste the whole pitch again. If they asked a question we
can't honestly answer yet (how many users, does it work), say so plainly and
say when we will know.
