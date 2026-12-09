import { theme as antdTheme, type ThemeConfig } from 'antd';
import { brand, radius, risk } from './tokens';

export const appTheme: ThemeConfig = {
  hashed: false,
  token: {
    colorPrimary: brand.action,
    colorInfo: brand.action,
    colorSuccess: risk.bajo.fill,
    colorWarning: risk.medio.fill,
    colorError: risk.critico.fill,
    colorTextBase: brand.text,
    colorBgBase: brand.surface,
    colorBgLayout: brand.background,
    colorBorder: brand.border,
    borderRadius: radius.base,
    borderRadiusSM: radius.small,
    borderRadiusLG: radius.base,
    fontFamily: "'Inter Variable', Inter, system-ui, -apple-system, 'Segoe UI', sans-serif",
    fontSize: 14,
    sizeUnit: 4,
    sizeStep: 4,
    controlHeight: 32,
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.08)',
    boxShadowSecondary: '0 2px 8px rgba(15, 23, 42, 0.12)',
    motion: true,
  },
  components: {
    Layout: { headerBg: brand.primary, siderBg: brand.primary, headerHeight: 48, headerPadding: '0 16px' },
    Menu: { darkItemBg: brand.primary, darkSubMenuItemBg: brand.primary },
    Table: { headerBg: '#EEF2F6', cellPaddingBlockSM: 6, cellPaddingInlineSM: 8 },
    Drawer: { footerPaddingBlock: 12 },
  },
  algorithm: antdTheme.defaultAlgorithm,
};
