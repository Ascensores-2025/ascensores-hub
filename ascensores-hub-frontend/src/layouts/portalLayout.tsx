import { useViewState } from '../hooks/useViewState';
import { ViewLoadingBoundary } from '../components/navigation/viewLoadingBoundary';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  TriangleAlert,
  CalendarCheck2,
  Wrench,
  Building2,
  Users,
  ContactRound,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
} from 'lucide-react';
import { Button, Layout, Tooltip } from 'antd';
import type { Sesion } from '../types/modelosDominio';
import brandIcon from '../../assets/logo/A-BOTON-BLANCO 1.png';
import bcpLogo from '../../assets/logo/bcp.svg';
import './portalLayout.css';

const navigation = [
  { to: '/', label: 'Resumen', icon: LayoutDashboard },
  { to: '/emergencias', label: 'Emergencias', icon: TriangleAlert },
  { to: '/preventivos', label: 'Mant. preventivo', icon: CalendarCheck2 },
  { to: '/correctivos', label: 'Mant. correctivo', icon: Wrench },
  { to: '/maquinas', label: 'Máquinas', icon: Building2 },
];
const administration = [
  { to: '/clientes', label: 'Clientes', icon: ContactRound },
  { to: '/usuarios', label: 'Usuarios y accesos', icon: Users },
];

export function PortalLayout({ session, onLogout }: { session: Sesion; onLogout: () => void }) {
  const { pathname } = useLocation();
  const isEmergency = pathname === '/emergencias';
  const isPreventive = pathname === '/preventivos';
  const isCorrective = pathname === '/correctivos';
  const isMachines = pathname === '/maquinas';
  const administrationTitle =
    pathname === '/'
      ? 'Resumen general'
      : pathname === '/clientes'
        ? 'Clientes'
        : pathname === '/usuarios'
          ? 'Usuarios y accesos'
          : '';
  const isCompactView = isPreventive || isCorrective || isMachines || !!administrationTitle;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [resumenEsBcp, setResumenEsBcp] = useState(false);
  const clienteEsBcp = resumenEsBcp;
  const [desktopCollapsed, setDesktopCollapsed] = useViewState('desktopCollapsed', false, 'layout');
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 800px)').matches);
  const collapsed = !isMobile && desktopCollapsed;

  useEffect(() => {
    const media = window.matchMedia('(max-width: 800px)');
    const handleViewport = () => {
      setIsMobile(media.matches);
      setMobileOpen(false);
    };
    media.addEventListener('change', handleViewport);
    return () => media.removeEventListener('change', handleViewport);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        document.getElementById('mobile-navigation-trigger')?.focus();
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [mobileOpen]);

  function closeMobileMenu() {
    setMobileOpen(false);
    if (isMobile) document.getElementById('mobile-navigation-trigger')?.focus();
  }

  function renderNavigation(items: typeof navigation) {
    return items.map((item) => (
      <Tooltip
        key={item.to}
        title={collapsed ? item.label : undefined}
        placement="right"
        trigger={['hover', 'focus']}
      >
        <NavLink
          to={item.to}
          end={item.to === '/'}
          onClick={closeMobileMenu}
          aria-label={item.label}
          className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
        >
          <item.icon size={18} aria-hidden="true" />
          <span className="nav-link-label">{item.label}</span>
        </NavLink>
      </Tooltip>
    ));
  }

  return (
    <div className={`portal-shell ${collapsed ? 'is-sidebar-collapsed' : ''}`}>
      <a href="#main-content" className="skip-link">
        Saltar al contenido
      </a>
      {isMobile && (
        <button
          className={`nav-overlay ${mobileOpen ? 'is-open' : ''}`}
          aria-label="Cerrar navegación"
          aria-hidden={!mobileOpen}
          tabIndex={mobileOpen ? 0 : -1}
          inert={!mobileOpen}
          onClick={closeMobileMenu}
        />
      )}
      <Layout.Sider
        id="portal-navigation"
        aria-label="Menú de la plataforma"
        className={`sidebar ${mobileOpen ? 'is-open' : ''}`}
        trigger={null}
        collapsible
        collapsed={collapsed}
        width={242}
        collapsedWidth={76}
        inert={isMobile && !mobileOpen}
      >
        <div className="sidebar-brand-row">
          <Tooltip
            title={collapsed ? 'Ascensores Hub' : undefined}
            placement="right"
            trigger={['hover', 'focus']}
          >
            <NavLink
              className="brand"
              to="/"
              aria-label="Ascensores Hub, ir al resumen"
              onClick={closeMobileMenu}
            >
              <span className="brand-symbol">
                <img src={brandIcon} width={32} height={32} alt="" aria-hidden="true" />
              </span>
              <span className="brand-text">
                Ascensores Hub<small>PORTAL DE MANTENIMIENTO</small>
              </span>
            </NavLink>
          </Tooltip>
          <Button
            type="text"
            className="sidebar-mobile-close"
            aria-label="Cerrar navegación"
            onClick={closeMobileMenu}
            icon={<X size={18} />}
          />
        </div>
        <div className="nav-section-label">OPERACIÓN</div>
        <nav aria-label="Navegación principal">{renderNavigation(navigation)}</nav>
        {session.rol === 'Administrador' && (
          <>
            <div className="nav-section-label">ADMINISTRACIÓN</div>
            <nav aria-label="Administración">{renderNavigation(administration)}</nav>
          </>
        )}
        <div className="sidebar-bottom">
          <div className="profile">
            <Tooltip
              title={collapsed ? `${session.nombre} · ${session.rol}` : undefined}
              placement="right"
              trigger={['hover', 'focus']}
            >
              <span
                className="avatar"
                aria-label={`${session.nombre}, ${session.rol}`}
                tabIndex={collapsed ? 0 : undefined}
              >
                {session.nombre.slice(0, 2).toUpperCase()}
              </span>
            </Tooltip>
            <div className="profile-text">
              <strong>{session.nombre}</strong>
              <small>{session.rol}</small>
            </div>
            <Tooltip
              title="Cerrar sesión"
              placement={collapsed ? 'right' : 'top'}
              trigger={['hover', 'focus']}
            >
              <Button
                type="text"
                onClick={onLogout}
                aria-label="Cerrar sesión"
                size="large"
                style={{ color: 'inherit' }}
                icon={<LogOut size={17} />}
              />
            </Tooltip>
          </div>
          <span className="sidebar-caption">Ascensores Hub · 2026</span>
        </div>
      </Layout.Sider>
      <div className="portal-workspace">
        <header
          className={`topbar ${isEmergency ? 'topbar-emergency' : isCompactView ? 'topbar-preventive' : ''} ${isCorrective || isMachines || administrationTitle ? 'topbar-corrective' : ''}`}
        >
          <div className="topbar-heading">
            <Button
              id="mobile-navigation-trigger"
              type="text"
              className="mobile-menu"
              onClick={() => setMobileOpen((open) => !open)}
              aria-label={mobileOpen ? 'Cerrar navegación' : 'Abrir navegación'}
              aria-expanded={mobileOpen}
              aria-controls="portal-navigation"
              icon={<Menu size={22} />}
            />
            <Tooltip
              title={collapsed ? 'Expandir menú' : 'Contraer menú'}
              trigger={['hover', 'focus']}
            >
              <Button
                type="text"
                className="sidebar-collapse-trigger"
                onClick={() => setDesktopCollapsed((value) => !value)}
                aria-label={collapsed ? 'Expandir menú' : 'Contraer menú'}
                aria-expanded={!collapsed}
                aria-controls="portal-navigation"
                icon={collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
              />
            </Tooltip>
            {isEmergency ? (
              <h1 className="topbar-page-title">Dashboard de Operaciones de Emergencia</h1>
            ) : isCompactView ? (
              <h1 className="topbar-page-title">
                {administrationTitle ||
                  (isMachines
                    ? 'Mis máquinas'
                    : `Mantenimiento ${isCorrective ? 'correctivo' : 'preventivo'}`)}
              </h1>
            ) : (
              <span>Plataforma de mantenimiento</span>
            )}
          </div>
          <div className="topbar-actions">
            {clienteEsBcp && (
              <img className="topbar-client-logo" src={bcpLogo} alt="Banco de Crédito del Perú" />
            )}
            <Button className="topbar-logout" onClick={onLogout} icon={<LogOut size={16} />}>
              Salir
            </Button>
          </div>
        </header>
        <main id="main-content" tabIndex={-1}>
          <ViewLoadingBoundary
            key={pathname}
            pathname={pathname}
            isAdmin={session.rol === 'Administrador'}
          >
            <Outlet context={{ setResumenEsBcp }} />
          </ViewLoadingBoundary>
        </main>
        <footer className="portal-footer">
          <span>Ascensores Hub</span>
        </footer>
      </div>
    </div>
  );
}
