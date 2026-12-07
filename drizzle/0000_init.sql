CREATE TABLE "allocation_slots" (
	"cohort" text NOT NULL,
	"slot" integer NOT NULL,
	"block" integer NOT NULL,
	"sequence" text NOT NULL,
	"participant_id" uuid,
	"assigned_at" timestamp with time zone,
	CONSTRAINT "allocation_slots_cohort_slot_pk" PRIMARY KEY("cohort","slot")
);
--> statement-breakpoint
CREATE TABLE "analysis_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"researcher_id" uuid NOT NULL,
	"dataset_sha256" text NOT NULL,
	"summary" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"researcher_id" uuid,
	"action" text NOT NULL,
	"target" text,
	"detail" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "baseline_responses" (
	"participant_id" uuid PRIMARY KEY NOT NULL,
	"instrument_version" text NOT NULL,
	"answers" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "behavioural_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"participant_id" uuid NOT NULL,
	"session_id" uuid,
	"experiment_version" text NOT NULL,
	"condition" text,
	"task_id" text,
	"sequence" text,
	"event_type" text NOT NULL,
	"event_schema_version" smallint NOT NULL,
	"origin" text NOT NULL,
	"server_timestamp" timestamp with time zone DEFAULT now() NOT NULL,
	"client_timestamp" timestamp with time zone,
	"client_sequence" integer,
	"entity_type" text,
	"entity_id" text,
	"payload" jsonb NOT NULL,
	"idempotency_key" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "config_approvals" (
	"config_version_id" text NOT NULL,
	"researcher_id" uuid NOT NULL,
	"statement" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "config_approvals_config_version_id_researcher_id_pk" PRIMARY KEY("config_version_id","researcher_id")
);
--> statement-breakpoint
CREATE TABLE "config_versions" (
	"id" text PRIMARY KEY NOT NULL,
	"experiment_id" text NOT NULL,
	"status" text NOT NULL,
	"content_hash" text NOT NULL,
	"content" jsonb NOT NULL,
	"approved_at" timestamp with time zone,
	"approved_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "consents" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"participant_id" uuid NOT NULL,
	"consent_version" text NOT NULL,
	"decision" text NOT NULL,
	"acknowledgements" jsonb NOT NULL,
	"optional_transcript_retention" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conversation_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"turn" integer NOT NULL,
	"role" text NOT NULL,
	"content_redacted" text,
	"char_count" integer NOT NULL,
	"redaction_count" integer DEFAULT 0 NOT NULL,
	"intent" text,
	"requested_at" timestamp with time zone,
	"responded_at" timestamp with time zone,
	"latency_ms" integer,
	"provider" text,
	"model" text,
	"prompt_version" text,
	"inference_settings" jsonb,
	"input_tokens" integer,
	"output_tokens" integer,
	"retries" integer DEFAULT 0 NOT NULL,
	"error_class" text,
	"grounding_dropped" integer DEFAULT 0 NOT NULL,
	"idempotency_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "data_quality_flags" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"participant_id" uuid NOT NULL,
	"rule" text NOT NULL,
	"severity" text NOT NULL,
	"detail" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "eligibility_responses" (
	"participant_id" uuid PRIMARY KEY NOT NULL,
	"is_adult" boolean NOT NULL,
	"understands_english" boolean NOT NULL,
	"shopped_online_last_12m" boolean NOT NULL,
	"previously_participated" boolean NOT NULL,
	"eligible" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "experimental_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"participant_id" uuid NOT NULL,
	"period" smallint NOT NULL,
	"condition" text NOT NULL,
	"task_id" text NOT NULL,
	"assistant_config_id" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"first_assistant_at" timestamp with time zone,
	"first_recommendation_at" timestamp with time zone,
	"decided_at" timestamp with time zone,
	"questionnaire_started_at" timestamp with time zone,
	"questionnaire_completed_at" timestamp with time zone,
	"participant_message_count" integer DEFAULT 0 NOT NULL,
	"assistant_message_count" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "experiments" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"lifecycle_state" text NOT NULL,
	"active_config_version_id" text,
	"main_target" integer DEFAULT 100 NOT NULL,
	"main_hard_cap" integer DEFAULT 110 NOT NULL,
	"pilot_target" integer DEFAULT 12 NOT NULL,
	"enrolment_paused" boolean DEFAULT false NOT NULL,
	"ethics_status" text DEFAULT 'NOT_SUBMITTED' NOT NULL,
	"ethics_reference" text,
	"ethics_recorded_at" timestamp with time zone,
	"ethics_recorded_by" uuid,
	"preregistration_url" text,
	"allocation_seed_hash" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "export_manifests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"researcher_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"lifecycle_state" text NOT NULL,
	"files" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lifecycle_transitions" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"experiment_id" text NOT NULL,
	"from_state" text NOT NULL,
	"to_state" text NOT NULL,
	"reason" text NOT NULL,
	"researcher_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "llm_inflight" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "llm_quota_days" (
	"day" date PRIMARY KEY NOT NULL,
	"request_limit" integer NOT NULL,
	"requests_used" integer DEFAULT 0 NOT NULL,
	"requests_reserved" integer DEFAULT 0 NOT NULL,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"failures" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "participant_exclusions" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"participant_id" uuid NOT NULL,
	"rule" text NOT NULL,
	"decision" text NOT NULL,
	"rationale" text NOT NULL,
	"researcher_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "participants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"experiment_id" text NOT NULL,
	"cohort" text NOT NULL,
	"config_version_id" text NOT NULL,
	"session_token_hash" text NOT NULL,
	"withdrawal_code_hash" text,
	"completion_code" text,
	"source" text DEFAULT 'direct' NOT NULL,
	"campaign" text,
	"device_category" text,
	"os_family" text,
	"browser_family" text,
	"viewport_category" text,
	"browser_language" text,
	"utc_offset_bucket" text,
	"stage" text NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"consented_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"withdrawn_at" timestamp with time zone,
	"last_active_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "protocol_deviations" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"experiment_id" text NOT NULL,
	"description" text NOT NULL,
	"impact" text NOT NULL,
	"researcher_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "questionnaire_responses" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"participant_id" uuid NOT NULL,
	"session_id" uuid,
	"instrument_version" text NOT NULL,
	"block" text NOT NULL,
	"item_id" text NOT NULL,
	"value" integer,
	"text_value" text,
	"presentation_order" integer NOT NULL,
	"answered_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"bucket" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "rate_limits_bucket_window_start_pk" PRIMARY KEY("bucket","window_start")
);
--> statement-breakpoint
CREATE TABLE "recommendations" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"message_id" uuid NOT NULL,
	"product_id" text NOT NULL,
	"rank" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recruitment_sources" (
	"code" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"completion_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "researcher_invites" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"researcher_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "researcher_sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"researcher_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "researchers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"display_name" text NOT NULL,
	"password_hash" text,
	"password_updated_at" timestamp with time zone,
	"disabled" boolean DEFAULT false NOT NULL,
	"failed_logins" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "selections" (
	"session_id" uuid PRIMARY KEY NOT NULL,
	"product_id" text,
	"no_selection" boolean NOT NULL,
	"price_inr" integer,
	"within_budget" boolean,
	"was_recommended" boolean NOT NULL,
	"was_top_recommendation" boolean NOT NULL,
	"selection_changes" integer DEFAULT 0 NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sequence_assignments" (
	"participant_id" uuid PRIMARY KEY NOT NULL,
	"cohort" text NOT NULL,
	"slot" integer NOT NULL,
	"block" integer NOT NULL,
	"sequence" text NOT NULL,
	"first_condition" text NOT NULL,
	"first_task" text NOT NULL,
	"second_condition" text NOT NULL,
	"second_task" text NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "technical_errors" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"participant_id" uuid,
	"session_id" uuid,
	"area" text NOT NULL,
	"error_class" text NOT NULL,
	"detail" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "visit_counters" (
	"day" date NOT NULL,
	"source" text NOT NULL,
	"page" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "visit_counters_day_source_page_pk" PRIMARY KEY("day","source","page")
);
--> statement-breakpoint
CREATE TABLE "withdrawal_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"participant_ref" text NOT NULL,
	"cohort" text NOT NULL,
	"stage_at_withdrawal" text NOT NULL,
	"channel" text NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "allocation_slots" ADD CONSTRAINT "allocation_slots_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "baseline_responses" ADD CONSTRAINT "baseline_responses_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "behavioural_events" ADD CONSTRAINT "behavioural_events_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "behavioural_events" ADD CONSTRAINT "behavioural_events_session_id_experimental_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."experimental_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "config_approvals" ADD CONSTRAINT "config_approvals_config_version_id_config_versions_id_fk" FOREIGN KEY ("config_version_id") REFERENCES "public"."config_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "config_approvals" ADD CONSTRAINT "config_approvals_researcher_id_researchers_id_fk" FOREIGN KEY ("researcher_id") REFERENCES "public"."researchers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "config_versions" ADD CONSTRAINT "config_versions_experiment_id_experiments_id_fk" FOREIGN KEY ("experiment_id") REFERENCES "public"."experiments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_messages" ADD CONSTRAINT "conversation_messages_session_id_experimental_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."experimental_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "data_quality_flags" ADD CONSTRAINT "data_quality_flags_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eligibility_responses" ADD CONSTRAINT "eligibility_responses_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "experimental_sessions" ADD CONSTRAINT "experimental_sessions_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lifecycle_transitions" ADD CONSTRAINT "lifecycle_transitions_experiment_id_experiments_id_fk" FOREIGN KEY ("experiment_id") REFERENCES "public"."experiments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participant_exclusions" ADD CONSTRAINT "participant_exclusions_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participants" ADD CONSTRAINT "participants_experiment_id_experiments_id_fk" FOREIGN KEY ("experiment_id") REFERENCES "public"."experiments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_deviations" ADD CONSTRAINT "protocol_deviations_experiment_id_experiments_id_fk" FOREIGN KEY ("experiment_id") REFERENCES "public"."experiments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questionnaire_responses" ADD CONSTRAINT "questionnaire_responses_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questionnaire_responses" ADD CONSTRAINT "questionnaire_responses_session_id_experimental_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."experimental_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommendations" ADD CONSTRAINT "recommendations_session_id_experimental_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."experimental_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommendations" ADD CONSTRAINT "recommendations_message_id_conversation_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."conversation_messages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "researcher_invites" ADD CONSTRAINT "researcher_invites_researcher_id_researchers_id_fk" FOREIGN KEY ("researcher_id") REFERENCES "public"."researchers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "researcher_sessions" ADD CONSTRAINT "researcher_sessions_researcher_id_researchers_id_fk" FOREIGN KEY ("researcher_id") REFERENCES "public"."researchers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "selections" ADD CONSTRAINT "selections_session_id_experimental_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."experimental_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sequence_assignments" ADD CONSTRAINT "sequence_assignments_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "technical_errors" ADD CONSTRAINT "technical_errors_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "allocation_slots_participant_uq" ON "allocation_slots" USING btree ("participant_id");--> statement-breakpoint
CREATE INDEX "audit_log_created_idx" ON "audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "behavioural_events_idem_uq" ON "behavioural_events" USING btree ("participant_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "behavioural_events_session_idx" ON "behavioural_events" USING btree ("session_id","server_timestamp");--> statement-breakpoint
CREATE INDEX "behavioural_events_type_idx" ON "behavioural_events" USING btree ("event_type");--> statement-breakpoint
CREATE INDEX "consents_participant_idx" ON "consents" USING btree ("participant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "conversation_messages_idem_uq" ON "conversation_messages" USING btree ("session_id","idempotency_key","role");--> statement-breakpoint
CREATE INDEX "conversation_messages_session_idx" ON "conversation_messages" USING btree ("session_id","turn");--> statement-breakpoint
CREATE UNIQUE INDEX "data_quality_flags_uq" ON "data_quality_flags" USING btree ("participant_id","rule");--> statement-breakpoint
CREATE UNIQUE INDEX "experimental_sessions_participant_period_uq" ON "experimental_sessions" USING btree ("participant_id","period");--> statement-breakpoint
CREATE INDEX "participant_exclusions_participant_idx" ON "participant_exclusions" USING btree ("participant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "participants_session_token_uq" ON "participants" USING btree ("session_token_hash");--> statement-breakpoint
CREATE INDEX "participants_cohort_status_idx" ON "participants" USING btree ("cohort","status");--> statement-breakpoint
CREATE INDEX "participants_created_idx" ON "participants" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "questionnaire_responses_uq" ON "questionnaire_responses" USING btree ("participant_id","block","item_id","session_id");--> statement-breakpoint
CREATE INDEX "questionnaire_responses_participant_idx" ON "questionnaire_responses" USING btree ("participant_id");--> statement-breakpoint
CREATE INDEX "recommendations_session_idx" ON "recommendations" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "researcher_sessions_researcher_idx" ON "researcher_sessions" USING btree ("researcher_id");--> statement-breakpoint
CREATE UNIQUE INDEX "researchers_email_uq" ON "researchers" USING btree ("email");--> statement-breakpoint
CREATE INDEX "technical_errors_created_idx" ON "technical_errors" USING btree ("created_at");