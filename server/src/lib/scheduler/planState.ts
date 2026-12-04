/**
 * What the rest of the server may ask of a member's stored plan without
 * knowing how the plan is kept.
 *
 *   forgetQuestInPlan   a quest was deleted, put off until tomorrow or
 *                       finished: take its not-yet-started blocks out of the
 *                       stored plan (memory and database), so the Route, the
 *                       calendar feed and the member's other devices stop
 *                       showing it. It does not re-plan; the client asks for
 *                       that, or the next plan read does.
 *
 * The planner's owner fills this in (it is a stub until then, and a stub is
 * safe: the client also re-plans).
 */

export async function forgetQuestInPlan(userId: string, questId: string): Promise<void> {
  void userId;
  void questId;
}
