import { ViewStateProvider } from '../hooks/useViewState';
import { lazy, Component, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Alert, Button, Spin } from 'antd';
import { useSession } from '../hooks/useSession';
import { PortalLayout } from '../layouts/portalLayout';
import { LoginPage } from '../features/auth/loginPage';
const CatalogPage = lazy(() =>
  import('../features/catalog/catalogPage').then((module) => ({ default: module.CatalogPage })),
);
const EmergencyDashboardPage = lazy(() =>
  import('../features/emergencies/emergencyDashboardPage').then((module) => ({
    default: module.EmergencyDashboardPage,
  })),
);
const OperationsPage = lazy(() =>
  import('../features/operations/operationsPage').then((module) => ({
    default: module.OperationsPage,
  })),
);
const CorrectiveDashboardPage = lazy(() =>
  import('../features/corrective/correctiveDashboardPage').then((module) => ({
    default: module.CorrectiveDashboardPage,
  })),
);
const ElevatorsPage = lazy(() =>
  import('../features/elevators/elevatorsPage').then((module) => ({
    default: module.ElevatorsPage,
  })),
);
const ClientsPage = lazy(() =>
  import('../features/clients/clientsPage').then((module) => ({ default: module.ClientsPage })),
);
const UsersPage = lazy(() =>
  import('../features/users/usersPage').then((module) => ({ default: module.UsersPage })),
);
class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="error-panel">
        <Alert type="error" title="No se pudo mostrar esta pantalla." showIcon />
        <Button onClick={() => window.location.reload()}>Volver a cargar</Button>
      </div>
    ) : (
      this.props.children
    );
  }
}
export function App() {
  const { session, loading, logoutFailed, login, logout } = useSession();
  if (loading) return <Spin fullscreen />;
  if (logoutFailed) return (
    <div className="error-panel">
      <Alert type="error" title="No se pudo confirmar el cierre de sesión." showIcon />
      <Button onClick={() => void logout()}>Reintentar cierre de sesión</Button>
    </div>
  );
  return (
    <ErrorBoundary>
      <BrowserRouter>
        {!session ? (
          <LoginPage onLogin={login} />
        ) : (
          <ViewStateProvider>
            <Routes>
              <Route element={<PortalLayout session={session} onLogout={logout} />}>
                <Route index element={<CatalogPage session={session} />} />
                <Route path="emergencias" element={<EmergencyDashboardPage session={session} />} />
                <Route
                  path="preventivos"
                  element={<OperationsPage key="preventive" session={session} />}
                />
                <Route path="correctivos" element={<CorrectiveDashboardPage session={session} />} />
                <Route path="maquinas" element={<ElevatorsPage session={session} />} />
                <Route
                  path="clientes"
                  element={
                    session.rol === 'Administrador' ? <ClientsPage /> : <Navigate to="/" replace />
                  }
                />
                <Route
                  path="usuarios"
                  element={
                    session.rol === 'Administrador' ? <UsersPage /> : <Navigate to="/" replace />
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </ViewStateProvider>
        )}
      </BrowserRouter>
    </ErrorBoundary>
  );
}
