from sqlalchemy import text


def start_run(connection, source_table, contract, target_table):
    """Registra una ejecución en curso y devuelve el ID de auditoría."""
    return connection.scalar(text("""
        INSERT INTO sisman_sync_run (
            source_table, source_contract, target_table, status
        ) VALUES (
            :source, :contract, :target, 'running'
        ) RETURNING id
    """), {"source": source_table, "contract": contract,
           "target": target_table})


def lock_sync(connection, lock_key):
    """Espera a que termine otra ejecución del mismo trabajo antes de continuar."""
    connection.execute(text("SELECT pg_advisory_xact_lock(:lock_key)"), {"lock_key": lock_key})


def finish_run(connection, run_id, status, extracted_at, row_count,
               stage=None, error_code=None, error_detail=None):
    """Cierra la auditoría con el total extraído y el error si lo hubo."""
    connection.execute(text("""
        UPDATE sisman_sync_run
        SET status = :status, extracted_at = :extracted_at, rows_extracted = :row_count,
            finished_at = clock_timestamp(), error_stage = :stage,
            error_code = :error_code, error_detail = :error_detail
        WHERE id = :run_id
    """), dict(run_id=run_id, status=status, extracted_at=extracted_at,
              row_count=row_count, stage=stage, error_code=error_code, error_detail=error_detail))
