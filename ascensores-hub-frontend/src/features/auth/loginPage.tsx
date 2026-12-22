import { useState } from 'react';
import { Alert, Button, Form, Input } from 'antd';
import type { Sesion } from '../../types/modelosDominio';
import { loginWithApi } from '../../api/portalRepository';
import brandIcon from '../../../assets/logo/A-BOTON-AZUL 1.png';
import './login.css';

type DatosAcceso = { nombreUsuario: string; contrasena: string; codigoCliente?: string };
export function LoginPage({ onLogin }: { onLogin: (session: Sesion) => void }) {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function submit(values: DatosAcceso) {
    setError('');
    setLoading(true);
    const { nombreUsuario, contrasena, codigoCliente = '' } = values;
    try {
      onLogin(await loginWithApi(nombreUsuario, contrasena, codigoCliente));
    } catch (error) {
      setError(error instanceof Error && 'status' in error && error.status === 401
        ? 'Usuario, contraseña o código de cliente incorrectos.'
        : 'No se pudo conectar con el servidor. Inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  }
  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-heading">
        <div className="login-brand">ASCENSORES HUB</div>
        <img className="login-logo" src={brandIcon} alt="" />
        <h1 id="login-heading">Iniciar sesión</h1>
        <p className="login-subtitle">Ingresa a la plataforma de gestión de ascensores</p>
        {error && <Alert type="error" title={error} showIcon />}
        <Form<DatosAcceso> layout="vertical" onFinish={submit} requiredMark={false} size="medium">
          <Form.Item label="Usuario" name="nombreUsuario" rules={[{ required: true, whitespace: true, message: 'Ingresa tu usuario.' }]}>
            <Input autoComplete="username" placeholder="Ingresa tu usuario" />
          </Form.Item>
          <Form.Item label="Contraseña" name="contrasena" rules={[{ required: true, message: 'Ingresa tu contraseña.' }]}>
            <Input.Password autoComplete="current-password" placeholder="Ingresa tu contraseña" />
          </Form.Item>
          <Form.Item label="Código de cliente" name="codigoCliente" extra="Obligatorio para clientes.">
            <Input placeholder="Ingresa el código de cliente" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block size="medium" loading={loading}>Iniciar sesión</Button>
        </Form>
      </section>
    </main>
  );
}

