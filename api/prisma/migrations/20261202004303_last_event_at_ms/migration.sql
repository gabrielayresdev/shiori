-- Millisecond precision, to match the JS Date that transition() compares
-- against. Rows that took the now() default kept microseconds and could never
-- match, so their status could not change. Truncate rather than round.
ALTER TABLE "applications" ALTER COLUMN "last_event_at" SET DATA TYPE TIMESTAMPTZ(3) USING date_trunc('milliseconds', "last_event_at");
