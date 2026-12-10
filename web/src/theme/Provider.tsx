import { ConfigProvider, type ThemeConfig } from 'antd';
import esES from 'antd/locale/es_ES';
import { useSyncExternalStore, type ReactNode } from 'react';
import { civic, civicCss } from './tokens';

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
    controlHeight: 36,
    motionDurationFast: civic.motion.fast,
    motionDurationMid: civic.motion.normal,
    motionDurationSlow: civic.motion.overlay,
    motionEaseOut: civic.motion.easing,
    motionEaseOutCirc: civic.motion.easing,
    motionEaseInOut: civic.motion.easingInOut,
  },
  components: {
    Button: { primaryShadow: 'none', dangerShadow: 'none', fontWeight: 600 },
    Table: { headerBg: civic.background, cellPaddingBlock: 10 },
    Modal: { borderRadiusLG: civic.radius.large },
    Drawer: { paddingLG: 24 },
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
