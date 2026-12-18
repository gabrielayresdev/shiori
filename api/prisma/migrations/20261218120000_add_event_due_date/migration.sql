-- AlterTable
ALTER TABLE "events" ADD COLUMN     "due_date" DATE,
ADD COLUMN     "due_time" TIME(0);

-- RF18: a time only makes sense with a date.
ALTER TABLE "events" ADD CONSTRAINT "events_due_time_needs_date"
  CHECK ("due_time" IS NULL OR "due_date" IS NOT NULL);
