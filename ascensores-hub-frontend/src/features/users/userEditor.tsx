import type { Dispatch, ReactNode, SetStateAction } from 'react';
import type { FormInstance } from 'antd';
import { Alert, Button, Checkbox, Form, Input, Radio, Select, Spin, Switch } from 'antd';
import { ArrowLeft } from 'lucide-react';
import type { UserEditorData } from '../../api/portalRepository';
import type { Cliente, RolCliente, UsuarioPortal } from '../../types/modelosDominio';
import { prepararUsuario } from './userPermissions';

type Values = { nombre: string; apellido: string; correo: string; nombreUsuario: string; contrasena?: string };
type Props = { draft: UsuarioPortal; client: Cliente | null; editor: UserEditorData | null; clientSummary: ReactNode; form: FormInstance; save: (values: Values) => Promise<void>; error: string; saving: boolean; rolesError: boolean; loadingRoles: boolean; roles: RolCliente[]; setRolesReload: Dispatch<SetStateAction<number>>; setDraft: Dispatch<SetStateAction<UsuarioPortal | null>>; onClose: () => void };
export function UserEditor({ draft, client, editor, clientSummary, form, save, error, saving, rolesError, loadingRoles, roles, setRolesReload, setDraft, onClose }: Props) {
  return (
        <>
          <Spin spinning={saving} fullscreen size="large" tip={draft.id ? 'Guardando cambios...' : 'Creando usuario...'} />
          <header className="user-editor-heading">
            <h2>{draft.id ? 'Editar usuario' : 'Nuevo usuario'}</h2>
            <p>
              {draft.id
                ? 'Actualiza los datos, el rol y las vistas de este usuario.'
                : 'Elige el rol y las vistas de cada locación.'}
            </p>
            <Button
              type="link"
              icon={<ArrowLeft size={14} />}
              disabled={saving}
              onClick={() => onClose()}
            >
              Volver al cliente
            </Button>
          </header>
          {clientSummary}
          <Form
            form={form}
            layout="vertical"
            requiredMark={false}
            onFinish={save}
            className="user-editor-form"
            scrollToFirstError
          >
            {error && <Alert type="error" title={error} showIcon />}
            <div className="user-editor-columns">
              <div className="user-editor-main">
                <section className="admin-panel user-section">
                  <h3>1. Identidad y locaciones</h3>
                  <p>Identidad del usuario y ubicación permitida.</p>
                  <div className="user-name-fields">
                    {(['nombre', 'apellido'] as const).map((name) => (
                      <Form.Item
                        key={name}
                        label={`${name === 'nombre' ? 'Nombre' : 'Apellido'} *`}
                        name={name}
                        rules={[
                          { required: true, whitespace: true, message: `Ingresa el ${name}.` },
                        ]}
                      >
                        <Input
                          placeholder={name === 'nombre' ? 'Nombre' : 'Apellido'}
                          autoComplete={name === 'nombre' ? 'given-name' : 'family-name'}
                        />
                      </Form.Item>
                    ))}
                  </div>
                  <Form.Item
                    label="Correo electrónico *"
                    name="correo"
                    rules={[
                      { required: true, message: 'Ingresa un correo.' },
                      { type: 'email', message: 'Ingresa un correo válido.' },
                    ]}
                  >
                    <Input placeholder="usuario@empresa.com" autoComplete="email" />
                  </Form.Item>
                  <Form.Item
                    label="Usuario *"
                    name="nombreUsuario"
                    rules={[{ required: true, whitespace: true, message: 'Ingresa el usuario.' }]}
                  >
                    <Input placeholder="usuario.ejemplo" autoComplete="off" />
                  </Form.Item>
                  <Form.Item
                    label={draft.id ? 'Nueva contraseña (opcional)' : 'Contraseña'}
                    name="contrasena"
                    rules={[
                      { required: !draft.id, message: 'Ingresa una contraseña.' },
                      { min: 12, max: 128, message: 'Usa entre 12 y 128 caracteres.' },
                    ]}
                  >
                    <Input.Password autoComplete="new-password" />
                  </Form.Item>
                  <Form.Item
                    className="user-locations-field"
                    label="Locaciones habilitadas *"
                    extra="Puedes elegir una o varias locaciones."
                  >
                    <Select
                      className="user-locations-select"
                      styles={{
                        placeholder: { fontSize: 13 },
                        itemContent: { fontSize: 13 },
                        popup: { listItem: { fontSize: 13 } },
                      }}
                      aria-label="Locaciones habilitadas"
                      mode="multiple"
                      placeholder="Selecciona las locaciones"
                      value={draft.locaciones}
                      onChange={(locaciones) =>
                        setDraft(prepararUsuario({ ...draft, locaciones }, client!))
                      }
                      options={editor?.locales.map((local) => ({ value: String(local.id_local), label: editor.locales.filter((item) => item.nombre === local.nombre).length > 1 ? `${local.nombre} (ID ${local.id_local})` : local.nombre }))}
                    />
                  </Form.Item>
                  <div className="user-view-note">
                    <strong>Vistas independientes</strong>
                    <span>Cada locación conserva sus propias vistas.</span>
                  </div>
                </section>
                <section className="admin-panel user-section">
                  <h3>2. Rol del usuario</h3>
                  <p>El rol define funciones. Las vistas se asignan por usuario.</p>
                  {rolesError ? (
                    <Alert
                      type="error"
                      title="No se pudieron cargar los roles."
                      action={
                        <Button onClick={() => setRolesReload((value) => value + 1)}>
                          Reintentar
                        </Button>
                      }
                    />
                  ) : loadingRoles ? (
                    <p role="status">Cargando roles…</p>
                  ) : !roles.length ? (
                    <Alert type="warning" title="No hay roles disponibles para este cliente." />
                  ) : null}
                  <Radio.Group
                    className="user-role-options"
                    disabled={loadingRoles || rolesError}
                    value={
                      draft.idRol ??
                      roles.find(
                        (role) =>
                          role.codigo ===
                          (draft.rolCliente === 'Administrador' ? 'admin' : 'cliente'),
                      )?.idRol
                    }
                    onChange={(e) => {
                      const role = roles.find((role) => role.idRol === e.target.value);
                      if (role)
                        setDraft(role.codigo === 'admin'
                          ? prepararUsuario({ ...draft, idRol: role.idRol, rolCliente: 'Administrador', locaciones: [...client!.locaciones], vistasPorLocacion: Object.fromEntries(client!.locaciones.map((sede) => [sede, (editor?.vistas ?? []).map((vista) => vista.codigo)])) }, client!)
                          : prepararUsuario({ ...draft, idRol: role.idRol, rolCliente: 'Responsable de sede' }, client!));
                    }}
                  >
                    {roles.map((role) => (
                      <Radio key={role.idRol} value={role.idRol}>
                        <span>
                          <strong>{role.nombre}</strong>
                          <small>
                            {role.codigo === 'admin'
                              ? 'Selecciona todas las locaciones y vistas del cliente.'
                              : 'Gestiona su sede; las vistas se asignan por usuario.'}
                          </small>
                        </span>
                      </Radio>
                    ))}
                  </Radio.Group>
                  <div className="user-active">
                    <Switch
                      checked={draft.activo}
                      onChange={(activo) => setDraft({ ...draft, activo })}
                      aria-label="Usuario activo"
                    />
                    <span>Usuario {draft.activo ? 'activo' : 'inactivo'}</span>
                  </div>
                </section>
              </div>
              <div className="user-location-panels">
                {draft.locaciones.length ? (
                  draft.locaciones.map((sede, index) => (
                    <details
                      className="admin-panel user-section user-site-disclosure"
                      key={sede}
                      open={index === 0}
                    >
                      <summary>
                        <h3>
                          3.{index + 1} {editor?.locales.find((local) => String(local.id_local) === sede)?.nombre} {editor?.locales.filter((local) => local.nombre === editor.locales.find((item) => String(item.id_local) === sede)?.nombre).length! > 1 ? `(ID ${sede})` : ''}
                        </h3>
                        <p>{draft.vistasPorLocacion?.[sede]?.length ?? 0} vistas habilitadas</p>
                      </summary>
                      <div className="user-permission-options">
                        {editor?.vistas.map((item) => {
                          const id = item.codigo;
                          const vista = { id, nombre: item.nombre, descripcion: '' };
                          const checked =
                            draft.vistasPorLocacion?.[sede]?.includes(vista.id) ?? false;
                          return (
                            <Checkbox
                              key={vista.id}
                              checked={checked}
                              onChange={(e) => {
                                const current = draft.vistasPorLocacion?.[sede] ?? [];
                                setDraft({
                                  ...draft,
                                  vistasPorLocacion: {
                                    ...draft.vistasPorLocacion,
                                    [sede]: e.target.checked
                                      ? [...current, vista.id]
                                      : current.filter((v) => v !== vista.id),
                                  },
                                });
                              }}
                            >
                              <span className="user-permission-copy">
                                <strong>{vista.nombre}</strong>
                                <small>{vista.descripcion}</small>
                              </span>
                              <span className="user-permission-state">
                                {checked ? 'Visible' : 'Sin acceso'}
                              </span>
                            </Checkbox>
                          );
                        })}
                      </div>
                    </details>
                  ))
                ) : (
                  <section className="admin-panel user-section user-location-empty">
                    <h3>Vistas por locación</h3>
                    <p>Selecciona una locación para configurar sus vistas.</p>
                  </section>
                )}
              </div>
            </div>
            <footer className="user-editor-footer">
              <span>* Campos obligatorios</span>
              <Button disabled={saving} onClick={() => onClose()}>
                Cancelar
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={saving}
                disabled={loadingRoles || rolesError || !roles.length}
              >
                {draft.id ? 'Guardar cambios' : 'Crear usuario'}
              </Button>
            </footer>
          </Form>
        </>
  );
}
