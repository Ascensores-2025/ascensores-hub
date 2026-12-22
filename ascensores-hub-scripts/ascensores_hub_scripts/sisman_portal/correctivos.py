from .mantenimientos import MaintenanceSync


CORRECTIVOS_JOB = MaintenanceSync(
    source_procedure="ASC_SMAN_P_GET_CORRECTIVO",
    source_id="id_certif_correctivo",
    record_type="CORRECTIVO",
    detail_fields={field: field for field in (
        "id_tipo_correctivo", "id_solicitud", "id_informe", "fecha_llegada_correc",
        "fecha_salida_correc", "nombre_cliente", "email_cliente", "observacion", "trabajo",
        "id_origen_correctivo",
    )},
).job(874243)

extract_correctivos = CORRECTIVOS_JOB.extract
