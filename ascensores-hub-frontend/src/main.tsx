import React from 'react';
import ReactDOM from 'react-dom/client';
import { App as AntApp, ConfigProvider } from 'antd';
import { NotificationService } from './components/feedback/notificationService';
import esES from 'antd/locale/es_ES';
import 'antd/dist/reset.css';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/600.css';
import '@fontsource/roboto-slab/500.css';
import '@fontsource/roboto-slab/600.css';
import { App } from './app/app';
import { clearLegacyPortalStorage } from './api/legacyPortalStorage';
import { appTheme } from './theme/appTheme';
import { designTokens } from './theme/designTokens';
import { statusTokens } from './theme/statusTokens';
import './theme/global.css';
import './components/filters/sharedFilters.css';
import './theme/dashboardReadability.css';
const variables: Record<string, string> = {
  'brand-primary': designTokens.primary,
  'brand-primary-dark': designTokens.primaryDark,
  'surface-background': designTokens.background,
  'text-primary': designTokens.text,
  'text-secondary': designTokens.textMuted,
  'border-color': designTokens.border,
  'status-operativo': statusTokens.Operativo.color,
  'status-parado': statusTokens.Parado.color,
  'status-provisional': statusTokens.Provisional.color,
  'status-programado': statusTokens.Programado.color,
};
Object.entries(variables).forEach(([name, value]) =>
  document.documentElement.style.setProperty(`--${name}`, value),
);
clearLegacyPortalStorage();
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ConfigProvider theme={appTheme} locale={esES} componentSize="large">
      <AntApp>
        <NotificationService />
        <App />
      </AntApp>
    </ConfigProvider>
  </React.StrictMode>,
);
