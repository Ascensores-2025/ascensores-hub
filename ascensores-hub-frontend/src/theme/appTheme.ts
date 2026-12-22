import type { ThemeConfig } from 'antd';
import { designTokens as colors } from './designTokens';
import { statusTokens } from './statusTokens';

// Figma remains the visual source; Ant Design provides accessible behavior.
export const appTheme: ThemeConfig = {
  token: {
    colorPrimary: colors.primary,
    colorInfo: colors.primary,
    colorSuccess: statusTokens.Operativo.color,
    colorWarning: statusTokens.Provisional.color,
    colorError: colors.danger,
    colorText: colors.text,
    colorTextSecondary: colors.textMuted,
    colorBorder: colors.border,
    colorBorderSecondary: colors.border,
    colorBgLayout: colors.background,
    colorBgContainer: colors.surface,
    fontFamily: '"DM Sans", sans-serif',
    fontSize: 16,
    fontSizeSM: 14,
    fontSizeLG: 18,
    borderRadius: 6,
    controlHeight: 40,
    controlHeightLG: 44,
  },
  components: {
    Button: { fontWeight: 500, primaryShadow: 'none', defaultShadow: 'none' },
    Table: {
      headerBg: colors.background,
      headerColor: colors.textMuted,
      cellPaddingBlockSM: 14,
      cellPaddingInlineSM: 14,
    },
    Modal: { titleFontSize: 20 },
  },
};
