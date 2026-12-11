import { ConfigProvider, type ThemeConfig } from 'antd';
import esES from 'antd/locale/es_ES';
import { useSyncExternalStore, type ReactNode } from 'react';
import { brandPalette, civic, civicCss } from './tokens';

const motionQuery = '(prefers-reduced-motion: reduce)';

function subscribeToMotionPreference(listener: () => void) {
  const media = window.matchMedia?.(motionQuery);
  media?.addEventListener('change', listener);
  return () => media?.removeEventListener('change', listener);
}

function shouldReduceMotion() {
  return window.matchMedia?.(motionQuery).matches ?? false;
}

const baseTheme: ThemeConfig = {
  token: {
    colorPrimary: civic.action,
    colorInfo: civic.feedback.info,
    colorSuccess: civic.feedback.success,
    colorWarning: civic.feedback.warning,
    colorError: civic.feedback.error,
    colorBgLayout: civic.background,
    colorBgContainer: civic.surface,
    colorText: civic.text,
    colorTextSecondary: civic.muted,
    // AA contrast: Ant Design derives these from the base text and status colors, too light on white.
    colorTextDescription: civic.muted,
    colorTextTertiary: civic.muted,
    colorSuccessBg: '#e6f4ec',
    colorWarningBg: '#fbf1e2',
    colorErrorBg: '#fbe9eb',
    colorInfoBg: '#e8f0fa',
    colorBorder: civic.controlBorder,
    colorBorderSecondary: civic.border,
    fontFamily: civic.font,
    fontSize: 14,
    borderRadius: civic.radius.medium,
    borderRadiusLG: civic.radius.large,
    borderRadiusSM: civic.radius.small,
    colorLink: civic.action,
    colorBgElevated: civic.surface,
    colorFillAlter: civic.background,
    fontFamilyCode: "ui-monospace, 'SFMono-Regular', Menlo, monospace",
    controlHeight: 38,
    motionDurationFast: civic.motion.fast,
    motionDurationMid: civic.motion.normal,
    motionDurationSlow: civic.motion.overlay,
    motionEaseOut: civic.motion.easing,
    motionEaseOutCirc: civic.motion.easing,
    motionEaseInOut: civic.motion.easingInOut,
  },
  components: {
    Button: {
      borderRadius: 999,
      borderRadiusSM: 999,
      borderRadiusLG: 999,
      primaryShadow: 'none',
      dangerShadow: 'none',
      fontWeight: 650,
      defaultShadow: 'none',
    },
    Table: {
      headerBg: brandPalette.ink,
      headerColor: brandPalette.paper,
      headerSortActiveBg: brandPalette.inkRaised,
      headerSortHoverBg: brandPalette.inkRaised,
      headerSplitColor: brandPalette.inkLine,
      cellPaddingBlock: 10,
      borderColor: civic.border,
    },
    Modal: { borderRadiusLG: civic.radius.large, headerBg: civic.surface },
    Drawer: { paddingLG: 24 },
    Segmented: { itemSelectedBg: brandPalette.ink, itemSelectedColor: '#ffffff', trackBg: civic.background },
    Tag: { defaultBg: civic.background, defaultColor: civic.text },
    Steps: { colorPrimary: brandPalette.ink },
    Progress: { defaultColor: brandPalette.arroyo },
  },
};

const reducedTheme: ThemeConfig = { ...baseTheme, token: { ...baseTheme.token, motion: false } };

export function CivicThemeProvider({ children }: { children: ReactNode }) {
  const reduced = useSyncExternalStore(subscribeToMotionPreference, shouldReduceMotion, () => false);
  return (
    <ConfigProvider locale={esES} theme={reduced ? reducedTheme : baseTheme} wave={{ disabled: true }}>
      <style href="previa-civic-tokens" precedence="default">
        {civicCss}
      </style>
      {children}
    </ConfigProvider>
  );
}
