-- FINAL-block answers have session_id = NULL; make the uniqueness rule treat NULLs as equal so a
-- duplicate final submission can never store a second copy (PostgreSQL 15+).
DROP INDEX IF EXISTS "questionnaire_responses_uq";
--> statement-breakpoint
CREATE UNIQUE INDEX "questionnaire_responses_uq" ON "questionnaire_responses" USING btree ("participant_id","block","item_id","session_id") NULLS NOT DISTINCT;
