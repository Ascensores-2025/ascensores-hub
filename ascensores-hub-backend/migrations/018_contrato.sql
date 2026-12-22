-- Contrato por maquina; id_contrato se repite entre unidades.
CREATE TABLE IF NOT EXISTS contrato (
    id_contrato text NOT NULL,
    unidad varchar(10) NOT NULL,
    id_cliente text NOT NULL REFERENCES cliente(id_cliente),
    tipo_contrato text NOT NULL,
    estado text NOT NULL,
    contrato_base text NOT NULL,
    fecha_creacion timestamptz NOT NULL,
    fecha_actualizacion timestamptz NOT NULL,
    eliminado boolean NOT NULL DEFAULT false,
    PRIMARY KEY (id_contrato, unidad)
);
CREATE INDEX IF NOT EXISTS ix_contrato_id_cliente ON contrato(id_cliente);
