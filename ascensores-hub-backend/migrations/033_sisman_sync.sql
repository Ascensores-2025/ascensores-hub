CREATE TABLE sisman_sync_run (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source_table text NOT NULL,
    source_contract text NOT NULL,
    target_table text NOT NULL,
    target_columns text[] NOT NULL,
    started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    extracted_at timestamptz,
    finished_at timestamptz,
    rows_extracted integer,
    status text NOT NULL CHECK (status IN ('running', 'completed', 'failed')),
    error_stage text
);

CREATE TABLE sisman_sync_detail (
    run_id bigint NOT NULL REFERENCES sisman_sync_run(id),
    record_key jsonb NOT NULL,
    source_data jsonb NOT NULL,
    previous_data jsonb,
    outcome text NOT NULL CHECK (outcome IN ('inserted', 'updated', 'unchanged', 'skipped')),
    reason text,
    changed_at timestamptz,
    PRIMARY KEY (run_id, record_key)
);
