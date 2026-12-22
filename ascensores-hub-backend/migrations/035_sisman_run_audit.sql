-- Coordina el cambio con los sincronizadores de máquinas y correctivos.
SELECT pg_advisory_xact_lock(874242);
SELECT pg_advisory_xact_lock(874243);

UPDATE sisman_sync_run
SET target_table = upper(btrim(regexp_replace(target_table, '^.*[.,]', '')));

ALTER TABLE sisman_sync_run DROP COLUMN target_columns;
DROP TABLE sisman_sync_detail;
