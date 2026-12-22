import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Alert, Button, Input, Modal, Pagination, Spin, Switch } from 'antd';
import { Search, ChevronRight, Building2, MapPin } from 'lucide-react';
import { StatusBadge } from '../../components/feedback/statusBadge';
import { notify } from '../../components/feedback/notifications';
import { portalRepository } from '../../api/portalRepository';
import { clientFieldValue, clientStatusLabel } from '../../api/clientContracts';
import type { Cliente } from '../../types/modelosDominio';
import './admin.css';

export function ClientsPage() {
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [query, setQuery] = useState('');
  const [pagination, setPagination] = useState({ query: '', limit: 10, offset: 0 });
  const [total, setTotal] = useState(0);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Cliente | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailLoaded, setDetailLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [detailReload, setDetailReload] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPagination((value) =>
        value.query === query.trim() ? value : { ...value, query: query.trim(), offset: 0 },
      );
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    void portalRepository
      .paginarClientes(pagination, controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return;
        if (pagination.offset > 0 && pagination.offset >= page.total) {
          setPagination((value) => ({
            ...value,
            offset: Math.max(0, Math.ceil(page.total / value.limit) - 1) * value.limit,
          }));
          return;
        }
        setClientes(page.items);
        setTotal(page.total);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setClientes([]);
          setTotal(0);
          setError('No se pudieron cargar los clientes. Inténtalo de nuevo.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [pagination, reload]);

  const selectedId = selected?.id;
  const selectedCode = selected?.codigoCliente;
  useEffect(() => {
    if (!selectedId) return;
    const controller = new AbortController();
    setLoadingDetail(true);
    setDetailLoaded(false);
    setDetailError('');
    void portalRepository
      .listarSedesCliente(selectedCode, controller.signal)
      .then((locaciones) => {
        if (!controller.signal.aborted) {
          setSelected((client) => (client?.id === selectedId ? { ...client, locaciones } : client));
          setDetailLoaded(true);
        }
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted)
          setDetailError(`No se pudieron cargar las sedes del cliente. ${error.message}`);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDetail(false);
      });
    return () => controller.abort();
  }, [selectedId, selectedCode, detailReload]);

  async function cambiarEstado(client: Cliente, activo: boolean) {
    setSaving(true);
    setDetailError('');
    try {
      const saved = await portalRepository.guardarCliente({ ...client, activo });
      setSelected(saved);
      setReload((value) => value + 1);
      notify.success('Estado del cliente actualizado');
    } catch {
      setDetailError('No se pudo actualizar el estado del cliente. Inténtalo de nuevo.');
      notify.error('No se pudo actualizar el estado del cliente');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="admin-page">
      <header className="admin-page-toolbar">
        <p>Busca un cliente por nombre o RUC para consultar sus datos y administrar su acceso.</p>
      </header>
      {error && (
        <Alert
          type="error"
          title={error}
          action={<Button onClick={() => setReload((value) => value + 1)}>Reintentar</Button>}
        />
      )}
      <section className="admin-panel compact-detail-panel">
        <div className="admin-panel-heading">
          <h2>Clientes</h2>
          <span aria-live="polite">
            {total} {total === 1 ? 'cliente' : 'clientes'}
          </span>
        </div>
        <label className="client-search-label" htmlFor="client-search">
          Buscar por nombre o RUC
        </label>
        <Input
          id="client-search"
          className="client-search"
          prefix={<Search size={16} aria-hidden="true" />}
          placeholder="Buscar por nombre o RUC"
          value={query}
          maxLength={100}
          onChange={(event) => setQuery(event.target.value)}
          allowClear
        />
        <Spin spinning={loading}>
          <div className="client-results" aria-label="Resultados de clientes" aria-busy={loading}>
            {clientes.map((client) => (
              <button
                className="client-result"
                key={client.id}
                type="button"
                disabled={loading}
                onClick={() => setSelected(client)}
              >
                <span className="client-result-icon">
                  <Building2 size={19} aria-hidden="true" />
                </span>
                <span className="client-result-info">
                  <strong>{client.nombre}</strong>
                  <span>
                    RUC {client.ruc || 'no registrado'} · Código{' '}
                    {clientFieldValue(client.codigoCliente)}
                  </span>
                </span>
                <StatusBadge status={clientStatusLabel(client)} />
                <ChevronRight className="client-result-arrow" size={18} aria-hidden="true" />
              </button>
            ))}
            {!loading && !clientes.length && !error && (
              <div className="client-empty">
                <strong>
                  {pagination.query ? 'Sin coincidencias' : 'No hay clientes registrados'}
                </strong>
                <p>
                  {pagination.query
                    ? 'Prueba con otro nombre o número de RUC.'
                    : 'Los clientes aparecerán aquí cuando estén registrados.'}
                </p>
              </div>
            )}
          </div>
        </Spin>
        <div className="client-pagination">
          <Pagination
            current={Math.floor(pagination.offset / pagination.limit) + 1}
            pageSize={pagination.limit}
            total={total}
            pageSizeOptions={[10, 20, 50]}
            showSizeChanger
            responsive
            disabled={loading}
            showTotal={(count, range) =>
              count ? `${range[0]}–${range[1]} de ${count}` : '0 clientes'
            }
            onChange={(page, limit) =>
              setPagination((value) => ({
                ...value,
                limit,
                offset: limit !== value.limit ? 0 : (page - 1) * limit,
              }))
            }
          />
        </div>
      </section>
      <Modal
        className="admin-modal client-modal"
        width={800}
        title="Ficha del cliente"
        open={!!selected}
        closable={!saving}
        mask={{ closable: !saving }}
        keyboard={!saving}
        onCancel={() => setSelected(null)}
        footer={
          <div className="client-modal-actions">
            {selected?.activo ? (
              <Link to={`/usuarios?cliente=${encodeURIComponent(selected.id)}`}>
                <Button type="primary" disabled={loadingDetail || saving}>
                  Usuarios del cliente
                </Button>
              </Link>
            ) : (
              <Button type="primary" disabled>
                Usuarios del cliente
              </Button>
            )}
            <Button disabled={saving} onClick={() => setSelected(null)}>
              Cerrar
            </Button>
          </div>
        }
      >
        {selected && (
          <div className="admin-detail">
            <div className="client-detail-header">
              <div>
                <h2>{selected.nombre}</h2>
                <p>
                  RUC {selected.ruc || 'no registrado'} · Código{' '}
                  {clientFieldValue(selected.codigoCliente)}
                </p>
              </div>
              <StatusBadge status={clientStatusLabel(selected)} />
            </div>
            {detailError && (
              <Alert
                type="error"
                title={detailError}
                showIcon
                action={
                  <Button onClick={() => setDetailReload((value) => value + 1)}>Reintentar</Button>
                }
              />
            )}
            <ClientFacts client={selected} />
            <section
              className="client-sites"
              aria-labelledby="client-sites-heading"
              aria-busy={loadingDetail}
            >
              <div className="client-sites-heading">
                <div>
                  <h3 id="client-sites-heading">Sedes del cliente</h3>
                  <p>Cada ubicación pertenece a este cliente.</p>
                </div>
                {!loadingDetail && (
                  <span>
                    {selected.locaciones.length}{' '}
                    {selected.locaciones.length === 1 ? 'sede' : 'sedes'}
                  </span>
                )}
              </div>
              {loadingDetail ? (
                <p role="status">Cargando sedes…</p>
              ) : selected.locaciones.length ? (
                <ul className="client-sites-list">
                  {selected.locaciones.map((location, index) => (
                    <li key={`${location}-${index}`}>
                      <span className="client-site-icon">
                        <MapPin size={17} aria-hidden="true" />
                      </span>
                      <span>
                        <strong>{location}</strong>
                        <small>Vinculada a este cliente</small>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                !detailError && (
                  <p className="client-sites-empty">Este cliente no tiene sedes registradas.</p>
                )
              )}
            </section>
            <div className="client-access">
              <div>
                <strong>Estado del cliente</strong>
                <p>Activa o inactiva este cliente.</p>
              </div>
              <div className="admin-toggle">
                <Switch
                  loading={saving}
                  disabled={loadingDetail || !detailLoaded}
                  aria-label="Cliente activo en el portal"
                  checked={selected.activo}
                  onChange={(active) => void cambiarEstado(selected, active)}
                />
                <span>{clientStatusLabel(selected)}</span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function ClientFacts({ client }: { client: Cliente }) {
  const sections: { title: string; fields: [string, string | null | undefined][] }[] = [
    {
      title: 'Identificación',
      fields: [
        ['ID interno', client.id],
        ['Código de cliente', client.codigoCliente],
        ['Razón social', client.nombre],
        ['Número de documento / RUC', client.ruc],
        ['Documento', client.documento],
        ['Clase de cliente', client.claseCliente],
      ],
    },
    {
      title: 'Contacto',
      fields: [
        ['Contacto', client.contacto],
        ['Correo de contacto', client.correoContacto],
        ['Teléfono de contacto', client.telefonoContacto],
      ],
    },
    {
      title: 'Ubicación',
      fields: [
        ['Dirección', client.direccion],
        ['Edificio', client.edificio],
        ['Distrito', client.distrito],
        ['Provincia', client.provincia],
        ['Departamento', client.departamento],
      ],
    },
    {
      title: 'Información comercial',
      fields: [
        ['Tipo de contrato', client.tipoContrato],
        ['Grupo especial', client.grupoEspecial],
        ['Línea de negocio', client.lineaNegocio],
        ['Vendedor', client.vendedor],
      ],
    },
  ];
  return (
    <>
      {sections.map((section) => (
        <section className="client-detail-section" key={section.title}>
          <h3>{section.title}</h3>
          <dl className="client-facts">
            {section.fields.map(([label, value]) => (
              <div key={label} className={label === 'Dirección' ? 'client-fact-wide' : undefined}>
                <dt>{label}</dt>
                <dd>{clientFieldValue(value)}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <details className="client-record">
        <summary>Datos del registro</summary>
        <dl className="client-facts">
          {(
            [
              ['Fecha de creación', client.fechaCreacion],
              ['Última actualización', client.fechaActualizacion],
              ['Fecha de eliminación', client.fechaEliminacion],
              ['Creado por (ID)', client.idUsuarioCreacion],
              ['Actualizado por (ID)', client.idUsuarioActualizacion],
              ['Eliminado por (ID)', client.idUsuarioEliminacion],
              ['Eliminado', client.eliminado == null ? null : client.eliminado ? 'Sí' : 'No'],
            ] as [string, string | null | undefined][]
          ).map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{clientFieldValue(value)}</dd>
            </div>
          ))}
        </dl>
      </details>
    </>
  );
}
