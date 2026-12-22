import { useEffect, useState } from 'react';

import { Alert, Button, Form, Select, Spin, Tooltip } from 'antd';
import { notify } from '../../components/feedback/notifications';

import { Plus } from 'lucide-react';

import { useSearchParams } from 'react-router-dom';

import { portalRepository, type UserEditorData } from '../../api/portalRepository';

import type { Cliente, RolCliente, UsuarioPortal } from '../../types/modelosDominio';

import { DataTable } from '../../components/data/dataTable';

import { StatusBadge } from '../../components/feedback/statusBadge';

import { EmptyState } from '../../components/feedback/emptyState';

import { clientOptionLabel, clientSelectOptions } from '../../api/clientContracts';

import { prepararUsuario } from './userPermissions';

import '../clients/admin.css';

import './users.css';

import { UserEditor } from './userEditor';



export function UsersPage() {

  const [params] = useSearchParams();

  const [users, setUsers] = useState<UsuarioPortal[]>([]);

  const [roles, setRoles] = useState<RolCliente[]>([]);

  const [loadingRoles, setLoadingRoles] = useState(false);

  const [rolesError, setRolesError] = useState(false);

  const [rolesReload, setRolesReload] = useState(0);

  const [clientes, setClientes] = useState<Cliente[]>([]);

  const [clientId, setClientId] = useState(params.get('cliente') ?? '');

  const [client, setClient] = useState<Cliente | null>(null);

  const [clientSearch, setClientSearch] = useState('');

  const [clientOptions, setClientOptions] = useState({ query: '', offset: 0 });

  const [clientTotal, setClientTotal] = useState(0);

  const [loadingOptions, setLoadingOptions] = useState(true);

  const [optionsError, setOptionsError] = useState(false);

  const [loadingClient, setLoadingClient] = useState(false);

  const [loadingSites, setLoadingSites] = useState(false);

  const [clientReload, setClientReload] = useState(0);

  const [clientError, setClientError] = useState('');

  const [editor, setEditor] = useState<UserEditorData | null>(null);

  const [draft, setDraft] = useState<UsuarioPortal | null>(null);

  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);

  const [error, setError] = useState('');


  const [form] = Form.useForm();

  const editing = draft !== null;

  useEffect(() => {

    if (!editing) return;

    let active = true;

    setLoadingRoles(true);

    setRolesError(false);

    void portalRepository

      .listarRolesCliente()

      .then((value) => {

        if (active) setRoles(value);

      })

      .catch(() => {

        if (active) setRolesError(true);

      })

      .finally(() => {

        if (active) setLoadingRoles(false);

      });

    return () => {

      active = false;

    };

  }, [rolesReload, editing]);

  useEffect(() => {

    if (!clientId) { setUsers([]); setLoading(false); return; }

    const controller = new AbortController();

    setUsers([]);

    setLoading(true);

    setError('');

    void portalRepository.listarUsuariosCliente(clientId, controller.signal)

      .then((value) => { if (!controller.signal.aborted) setUsers(value); })

      .catch(() => { if (!controller.signal.aborted) setError('No se pudieron cargar los usuarios.'); })

      .finally(() => { if (!controller.signal.aborted) setLoading(false); });

    return () => controller.abort();

  }, [clientId]);

  useEffect(() => {

    const timer = setTimeout(() => {

      setClientOptions((value) =>

        value.query === clientSearch.trim() ? value : { query: clientSearch.trim(), offset: 0 },

      );

    }, 300);

    return () => clearTimeout(timer);

  }, [clientSearch]);

  useEffect(() => {

    if (clientOptions.query !== clientSearch.trim()) {

      setClientes([]);

      setClientTotal(0);

      setLoadingOptions(true);

      return;

    }

    const controller = new AbortController();

    setLoadingOptions(true);

    setOptionsError(false);

    void portalRepository

      .paginarClientesUsuarios({ ...clientOptions, limit: 20 }, controller.signal)

      .then((page) => {

        if (controller.signal.aborted) return;

        const activeClients = page.items.filter((client) => client.activo && !client.eliminado);

        setClientes((previous) =>

          clientOptions.offset === 0

            ? activeClients

            : [

                ...previous,

                ...activeClients.filter(

                  (client) => !previous.some((value) => value.id === client.id),

                ),

              ],

        );

        setClientTotal(page.total);

        setClientId((id) => id || activeClients[0]?.id || '');

      })

      .catch(() => {

        if (!controller.signal.aborted) {

          if (clientOptions.offset === 0) setClientes([]);

          setOptionsError(true);

        }

      })

      .finally(() => {

        if (!controller.signal.aborted) setLoadingOptions(false);

      });

    return () => controller.abort();

  }, [clientOptions, clientSearch]);

  useEffect(() => {

    const selectedOption = clientes.find((value) => value.id === clientId);

    setClient(selectedOption ?? null);

    setClientError('');

    if (!clientId) {

      setLoadingClient(false);

      setLoadingSites(false);

      return;

    }

    const controller = new AbortController();

    setLoadingClient(!selectedOption);

    setLoadingSites(true);

    const clientRequest = selectedOption

      ? Promise.resolve(selectedOption)

      : portalRepository.obtenerCliente(clientId, controller.signal);

    void clientRequest

      .then(async (value) => {

        if (controller.signal.aborted) return;

        setLoadingClient(false);

        if (!value.activo || value.eliminado) {

          setClient(null);

          setClientError('Selecciona un cliente activo para administrar sus usuarios.');

          return;

        }

        setClient(value);



      })

      .catch(() => {

        if (!controller.signal.aborted)

          setClientError(

            'No se pudo cargar el cliente. Selecciona otro cliente o vuelve a intentarlo.',

          );

      })

      .finally(() => {

        if (!controller.signal.aborted) {

          setLoadingClient(false);

          setLoadingSites(false);

        }

      });

    return () => controller.abort();

    // Buscar o paginar opciones no debe reiniciar la ficha del cliente seleccionado.

  }, [clientId, clientReload]);

  const rows = users.filter((u) => u.idCliente === clientId);

  async function edit(user?: UsuarioPortal) {

    if (!client || loadingSites || clientError) return;

    let editorData: UserEditorData;

    setLoadingSites(true);

    try {

      editorData = await portalRepository.obtenerEditorUsuario(client.id, user?.id);

      setEditor(editorData);

    } catch {

      setError('No se pudieron cargar las sedes y vistas del usuario.');

      return;

    } finally {

      setLoadingSites(false);

    }

    const clientWithSites = { ...client, locaciones: editorData.locales.map((local) => String(local.id_local)) };
    setClient(clientWithSites);
    if (user && editorData.usuario) {
      const account = editorData.usuario;
      const permisos = Object.fromEntries(editorData.locales.map((local) => [String(local.id_local), editorData.vistas.filter((vista) => editorData.accesos.find((access) => access.id_local === local.id_local)?.id_vistas.includes(vista.id_vista)).map((vista) => vista.codigo)]));
      user = { ...user, nombre: account.nombre_completo, correo: account.correo ?? '', nombreUsuario: account.nombre_usuario, idRol: account.id_rol, activo: account.estado === 'activo', locaciones: editorData.locales.filter((local) => (permisos[String(local.id_local)] ?? []).length > 0).map((local) => String(local.id_local)), vistasPorLocacion: permisos };
    }
    const value: UsuarioPortal = user

      ? { ...user, vistasPorLocacion: structuredClone(user.vistasPorLocacion ?? {}) }

      : {

          id: '',

          nombre: '',

          apellido: '',

          correo: '',

          nombreUsuario: '',

          rol: 'Cliente',

          rolCliente: 'Responsable de sede',

          idCliente: client.id,

          locaciones: [],

          activo: true,

          vistasPorLocacion: {},

        };

    // Los registros anteriores guardaban el nombre completo en un único campo.

    if (user && user.apellido === undefined) {

      const [nombre, ...apellido] = user.nombre.split(' ');

      value.nombre = nombre ?? '';

      value.apellido = apellido.join(' ');

    }

    setDraft(value);

    form.setFieldsValue({ ...value, contrasena: undefined });

    setError('');


  }

  async function save(values: {

    nombre: string;

    apellido: string;

    correo: string;

    nombreUsuario: string;

    contrasena?: string;

  }) {

    if (!draft || !client || !editor) return;

    const role =

      roles.find((role) => role.idRol === draft.idRol) ??

      (draft.idRol == null

        ? roles.find(

            (role) => role.codigo === (draft.rolCliente === 'Administrador' ? 'admin' : 'cliente'),

          )

        : undefined);

    if (loadingRoles || rolesError || !role) {

      setError('Selecciona un rol disponible antes de guardar el usuario.');
      notify.warning('Selecciona un rol disponible');

      return;

    }

    if (

      users.some(

        (u) =>

          u.id !== draft.id &&

          u.nombreUsuario.toLowerCase() === values.nombreUsuario.trim().toLowerCase(),

      )

    ) {

      form.setFields([{ name: 'nombreUsuario', errors: ['Ese usuario ya existe. Elige otro.'] }]);

      return;

    }

    if (!draft.locaciones.length) {

      setError('Selecciona al menos una locación habilitada.');
      notify.warning('Selecciona al menos una locación habilitada');

      return;

    }

    if (draft.locaciones.some((sede) => !(draft.vistasPorLocacion?.[sede]?.length))) {

      setError('Selecciona al menos una vista para cada locación.');
      notify.warning('Selecciona al menos una vista para cada locación');

      return;

    }

    const { contrasena, ...profile } = values;

    setSaving(true);

    setError('');

    try {

      await portalRepository.guardarUsuario(

        prepararUsuario(

          {

            ...draft,

            ...profile,

            idRol: role.idRol,

            rolCliente: role.codigo === 'admin' ? 'Administrador' : 'Responsable de sede',

            nombre: values.nombre.trim(),

            apellido: values.apellido.trim(),

            correo: values.correo.trim(),

            nombreUsuario: values.nombreUsuario.trim(),

            id: draft.id,

          },

          client,

        ),

        editor,

        contrasena,

      );

      setDraft(null);

      notify.success(draft.id ? 'Usuario actualizado' : 'Usuario creado');

      try {
        setUsers(await portalRepository.listarUsuariosCliente(client.id));
      } catch {
        notify.warning('Usuario guardado', 'No se pudo actualizar la lista de usuarios.');
      }

    } catch {

      setError('No se pudo guardar el usuario. Inténtalo de nuevo.');
      notify.error('No se pudo guardar el usuario', 'Inténtalo de nuevo.');

    } finally {

      setSaving(false);

    }

  }

  const clientSummary = client && (

    <div className="user-client-banner">

      <span className="user-client-avatar">

        {client.nombre === 'Banco de Crédito del Perú'

          ? 'BCP'

          : client.nombre.slice(0, 2).toUpperCase()}

      </span>

      <div>

        <span>Cliente asignado</span>

        <strong>{clientOptionLabel(client)}</strong>

        <small>Código de acceso: {client.codigoCliente || 'No registrado'}</small>

        <small>

          {rows.length} usuarios /{' '}

          {loadingSites ? 'Cargando locaciones...' : `${client.locaciones.length} locaciones`}

        </small>

      </div>

      <p>La cuenta queda asociada solo a este cliente</p>

    </div>

  );

  return (

    <div className="admin-page user-page">

      {draft ? (

        <UserEditor draft={draft} client={client} editor={editor} clientSummary={clientSummary} form={form} save={save} error={error} saving={saving} rolesError={rolesError} loadingRoles={loadingRoles} roles={roles} setRolesReload={setRolesReload} setDraft={setDraft} onClose={() => setDraft(null)} />

      ) : (

        <>

          <div className="user-client-selector">

            <label htmlFor="users-client">Cliente</label>

            <Select

              id="users-client"

              disabled={loadingSites}

              aria-label="Cliente"

              value={clientId || undefined}

              onChange={(id) => {

                setClientId(id);

                setError('');

              }}

              options={clientSelectOptions(clientes)}

              labelRender={({ label, value }) =>

                value === client?.id ? clientOptionLabel(client) : label

              }

              loading={loadingOptions || loadingClient}

              showSearch

              filterOption={false}

              searchValue={clientSearch}

              onSearch={(value) => setClientSearch(value.slice(0, 100))}

              notFoundContent={

                loadingOptions

                  ? 'Cargando clientes...'

                  : optionsError

                    ? 'No se pudieron cargar los clientes.'

                    : 'No hay clientes activos que coincidan.'

              }

              popupRender={(menu) => (

                <>

                  {menu}

                  {optionsError ? (

                    <Button

                      type="text"

                      block

                      onClick={() => setClientOptions((value) => ({ ...value }))}

                    >

                      Reintentar

                    </Button>

                  ) : (

                    clientes.length < clientTotal && (

                      <Button

                        type="text"

                        block

                        loading={loadingOptions}

                        onClick={() =>

                          setClientOptions((value) => ({ ...value, offset: value.offset + 20 }))

                        }

                      >

                        Cargar más clientes

                      </Button>

                    )

                  )}

                </>

              )}

              placeholder="Selecciona un cliente"

            />

          </div>

          {clientSummary}


          {error && <Alert type="error" title={error} showIcon />}

          {clientError && (

            <Alert

              type="error"

              title={clientError}

              showIcon

              action={

                <Button

                  onClick={() => {

                    setClientReload((value) => value + 1);

                  }}

                >

                  Reintentar cliente

                </Button>

              }

            />

          )}

          <section className="admin-panel">

            <div className="admin-panel-heading">

              <div>

                <h2>Usuarios del cliente</h2>

                <p className="user-list-description">

                  Las vistas de cada locación se editan en el usuario.

                </p>

              </div>

              <Button

                className="user-add"

                type="primary"

                aria-label="Nuevo usuario"

                title="Nuevo usuario"

                icon={<Plus size={18} />}

                disabled={!client || loadingSites || !!clientError}

                onClick={() => edit()}

              />

            </div>

            {!client ? (

              loadingOptions || loadingClient ? (

                <div className="users-list-loading" role="status" aria-live="polite">
                  <Spin size="large" />
                  <span>Cargando clientes…</span>
                </div>

              ) : (

                <EmptyState

                  title={

                    optionsError

                      ? 'No se pudieron cargar los clientes'

                      : clientId

                        ? 'Cliente no disponible'

                        : clientOptions.query

                          ? 'Sin coincidencias'

                          : 'No hay clientes activos'

                  }

                  description={

                    optionsError

                      ? 'Reintenta la consulta desde el selector.'

                      : clientId

                        ? 'Selecciona otro cliente activo para consultar sus usuarios.'

                        : clientOptions.query

                          ? 'Prueba con otro nombre o RUC.'

                          : 'Activa un cliente desde Clientes para administrar sus usuarios.'

                  }

                />

              )

            ) : loading ? (

              <div className="users-list-loading" role="status" aria-live="polite">
                <Spin size="large" />
                <span>Cargando usuarios…</span>
              </div>

            ) : (

              <DataTable<UsuarioPortal>

                key={clientId}

                rows={rows}

                getRowId={(u) => u.id}

                minWidth={850}

                emptyTitle="Ahora no hay usuarios para este cliente"

                emptyMessage="Crea un usuario y configura las vistas de sus locaciones."

                columns={[

                  {

                    key: 'nombre',

                    label: 'Persona',

                    render: (u) => (

                      <strong>

                        {u.nombre} {u.apellido}

                      </strong>

                    ),

                  },

                  {

                    key: 'rolCliente',

                    label: 'Rol',

                    render: (u) => u.rolCliente ?? 'Responsable de sede',

                  },

                  { key: 'nombreUsuario', label: 'Usuario' },

                  {

                    key: 'locaciones',

                    label: 'Locaciones',

                    render: (u) => (

                      <div className="user-cell-lines">

                        {u.locaciones.slice(0, 2).map((s) => (

                          <span key={s}>{s}</span>

                        ))}

                        {u.locaciones.length > 2 && (
                          <Tooltip title={<div>{u.locaciones.map((s) => <div key={s}>{s}</div>)}</div>}>
                            <span tabIndex={0}>+{u.locaciones.length - 2} más</span>
                          </Tooltip>
                        )}

                      </div>

                    ),

                  },

                  {

                    key: 'activo',

                    label: 'Estado',

                    render: (u) => <StatusBadge status={u.activo ? 'Activo' : 'Inactivo'} />,

                  },

                  {

                    key: 'actions',

                    label: 'Acción',

                    render: (u) => (

                      <Button

                        className="user-edit-action"

                        type="link"

                        size="small"

                        onClick={() => edit(u)}

                        aria-label={`Editar ${u.nombre}`}

                      >

                        Editar

                      </Button>

                    ),

                  },

                ]}

              />

            )}

          </section>

        </>

      )}

    </div>

  );

}

