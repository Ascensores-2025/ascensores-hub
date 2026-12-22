ALTER TABLE sisman_sync_run
    ADD COLUMN error_code text,
    ADD COLUMN error_detail text;
