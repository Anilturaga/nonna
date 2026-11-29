-- History is append-only: reject UPDATE and DELETE on every log/version table.
CREATE TRIGGER `doc_versions_no_update` BEFORE UPDATE ON `doc_versions` BEGIN SELECT RAISE(ABORT, 'doc_versions is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `doc_versions_no_delete` BEFORE DELETE ON `doc_versions` BEGIN SELECT RAISE(ABORT, 'doc_versions is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `pantry_events_no_update` BEFORE UPDATE ON `pantry_events` BEGIN SELECT RAISE(ABORT, 'pantry_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `pantry_events_no_delete` BEFORE DELETE ON `pantry_events` BEGIN SELECT RAISE(ABORT, 'pantry_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `cook_events_no_update` BEFORE UPDATE ON `cook_events` BEGIN SELECT RAISE(ABORT, 'cook_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `cook_events_no_delete` BEFORE DELETE ON `cook_events` BEGIN SELECT RAISE(ABORT, 'cook_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `photos_no_update` BEFORE UPDATE ON `photos` BEGIN SELECT RAISE(ABORT, 'photos is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `photos_no_delete` BEFORE DELETE ON `photos` BEGIN SELECT RAISE(ABORT, 'photos is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `assets_no_update` BEFORE UPDATE ON `assets` BEGIN SELECT RAISE(ABORT, 'assets is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `assets_no_delete` BEFORE DELETE ON `assets` BEGIN SELECT RAISE(ABORT, 'assets is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `agent_runs_no_update` BEFORE UPDATE ON `agent_runs` BEGIN SELECT RAISE(ABORT, 'agent_runs is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `agent_runs_no_delete` BEFORE DELETE ON `agent_runs` BEGIN SELECT RAISE(ABORT, 'agent_runs is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `agent_run_events_no_update` BEFORE UPDATE ON `agent_run_events` BEGIN SELECT RAISE(ABORT, 'agent_run_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `agent_run_events_no_delete` BEFORE DELETE ON `agent_run_events` BEGIN SELECT RAISE(ABORT, 'agent_run_events is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `docs_no_update` BEFORE UPDATE ON `docs` BEGIN SELECT RAISE(ABORT, 'docs is append-only'); END;
--> statement-breakpoint
CREATE TRIGGER `docs_no_delete` BEFORE DELETE ON `docs` BEGIN SELECT RAISE(ABORT, 'docs is append-only'); END;
