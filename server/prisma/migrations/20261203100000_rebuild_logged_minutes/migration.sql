-- Logged time never added up (finding SD1, docs/live-fix/round1-findings.json).
--
-- "quests"."actualMinutes" has no default, so a new quest starts with NULL,
-- and logging time wrote actualMinutes = actualMinutes + n, which is NULL in
-- SQL. Every hour-log entry and focus session was still written to the
-- activity log ("activity_log", kind 'quest.hours' or 'focus', "subjectId" =
-- the quest, "data"->'minutes' = the minutes), so the totals can be rebuilt
-- from those rows. The server now writes the total correctly
-- (routes/quests.ts logTime); this puts back the totals lost before that.
--
-- Data only: no table, column, index or constraint changes.
--
-- Only quests whose total is NULL, or 0, are touched:
--   * NULL is the broken total itself.
--   * 0 is what deleting an entry wrote on such a quest (0 minus the minutes,
--     never below 0), even when other entries were left.
--   * A total above 0 was written correctly (a restored export gives an
--     hour log its earlier total without any activity rows), so it is left
--     alone: rebuilding it from the rows would lose that earlier time.
-- Rows without a usable number of minutes (timer rows from before minutes
-- were kept) count as 0, the same rule as minutesOf() in lib/hourLog.ts.
-- An entry only counts for a quest of the same member.
--
-- Safe to run more than once: a rebuilt total is above 0, so a second run
-- finds nothing to change. It reads activity_log once (no lock beyond a
-- plain read) and updates only the affected quest rows (row locks only).
UPDATE "quests" AS q
SET "actualMinutes" = t.total
FROM (
  SELECT
    a."subjectId" AS quest_id,
    a."userId" AS user_id,
    LEAST(
      SUM(
        -- Nested CASE, so the cast only ever sees a JSON number (Postgres
        -- does not promise the order of the parts of an AND).
        CASE
          WHEN jsonb_typeof(a."data" -> 'minutes') = 'number' THEN
            CASE
              WHEN (a."data" ->> 'minutes')::numeric > 0
                AND (a."data" ->> 'minutes')::numeric <= 1440
              THEN round((a."data" ->> 'minutes')::numeric)
              ELSE 0
            END
          ELSE 0
        END
      ),
      2147483647
    )::integer AS total
  FROM "activity_log" AS a
  WHERE a."kind" IN ('quest.hours', 'focus')
    AND a."subjectId" IS NOT NULL
  GROUP BY a."subjectId", a."userId"
) AS t
WHERE q."id" = t.quest_id
  AND q."userId" = t.user_id
  AND (q."actualMinutes" IS NULL OR q."actualMinutes" = 0)
  AND t.total > 0;
