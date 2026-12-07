-- Append-only protection for raw research observations.
-- UPDATE is always refused. DELETE is refused unless the transaction has set
-- cclab.withdrawal_processing = 'on' (withdrawal) or cclab.purge = 'on' (audited synthetic/test purge).
CREATE OR REPLACE FUNCTION cclab_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'cclab: % is append-only (UPDATE refused)', TG_TABLE_NAME USING ERRCODE = 'P0001';
  END IF;
  IF coalesce(current_setting('cclab.withdrawal_processing', true), '') <> 'on'
     AND coalesce(current_setting('cclab.purge', true), '') <> 'on' THEN
    RAISE EXCEPTION 'cclab: % rows may only be deleted by withdrawal or audited purge', TG_TABLE_NAME USING ERRCODE = 'P0001';
  END IF;
  RETURN OLD;
END $$;
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['conversation_messages','recommendations','behavioural_events','questionnaire_responses','consents','eligibility_responses','baseline_responses','selections','sequence_assignments'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I_append_only ON %I', t, t);
    EXECUTE format('CREATE TRIGGER %I_append_only BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION cclab_append_only()', t, t);
  END LOOP;
END $$;
--> statement-breakpoint
-- Participants may only be deleted by withdrawal/purge as well (cascade source).
CREATE OR REPLACE FUNCTION cclab_participant_delete_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF coalesce(current_setting('cclab.withdrawal_processing', true), '') <> 'on'
     AND coalesce(current_setting('cclab.purge', true), '') <> 'on' THEN
    RAISE EXCEPTION 'cclab: participants may only be deleted by withdrawal or audited purge' USING ERRCODE = 'P0001';
  END IF;
  RETURN OLD;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS participants_delete_guard ON participants;
--> statement-breakpoint
CREATE TRIGGER participants_delete_guard BEFORE DELETE ON participants FOR EACH ROW EXECUTE FUNCTION cclab_participant_delete_guard();
--> statement-breakpoint
-- Lifecycle state values are constrained in the database too.
ALTER TABLE experiments ADD CONSTRAINT experiments_lifecycle_chk CHECK (lifecycle_state IN
  ('DEVELOPMENT','INTERNAL_TEST','PILOT','APPROVAL_PENDING','LIVE_COLLECTION','COLLECTION_PAUSED','COLLECTION_CLOSED','DATASET_FROZEN','ANALYSIS_UNLOCKED'));
--> statement-breakpoint
ALTER TABLE participants ADD CONSTRAINT participants_cohort_chk CHECK (cohort IN ('MAIN','PILOT','INTERNAL_TEST','SYNTHETIC'));
--> statement-breakpoint
ALTER TABLE allocation_slots ADD CONSTRAINT allocation_sequence_chk CHECK (sequence IN ('A','B','C','D'));
--> statement-breakpoint
ALTER TABLE experimental_sessions ADD CONSTRAINT sessions_condition_chk CHECK (condition IN ('T','G') AND period IN (1,2));
--> statement-breakpoint
ALTER TABLE questionnaire_responses ADD CONSTRAINT qr_value_chk CHECK (value IS NULL OR value BETWEEN 0 AND 7);
--> statement-breakpoint
-- Seed: the experiment starts in APPROVAL_PENDING (no public recruitment).
INSERT INTO experiments (id, title, lifecycle_state, main_target, main_hard_cap, pilot_target)
VALUES ('cc-lab-2027', 'From Chatbots to Live LLMs: A Controlled Experiment on Consumer Trust, Purchase Intention and Shopping Behaviour in Conversational Commerce', 'APPROVAL_PENDING', 100, 110, 12)
ON CONFLICT (id) DO NOTHING;
--> statement-breakpoint
INSERT INTO recruitment_sources (code, label) VALUES
  ('direct','Direct link'), ('reddit','Reddit'), ('surveycircle','SurveyCircle'), ('surveyswap','SurveySwap'),
  ('linkedin','LinkedIn'), ('whatsapp','WhatsApp'), ('academic','Academic communities'), ('other','Other approved source')
ON CONFLICT (code) DO NOTHING;
