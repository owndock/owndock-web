import { theme, type ThemeConfig } from 'antd'

import { colors, rounded, spacing, typography } from './tokens.json'

const px = (value: string) => Number.parseInt(value, 10)

export function consoleTheme(dark: boolean, reducedMotion: boolean): ThemeConfig {
  const palette = dark ? colors.dark : colors.light
  return {
    algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      motion: !reducedMotion,
      colorPrimary: colors.primary,
      colorPrimaryHover: '#1D4ED8',
      colorPrimaryActive: '#1E40AF',
      colorTextLightSolid: colors['on-primary'],
      colorInfo: palette.accent,
      colorSuccess: palette.good,
      colorWarning: palette.warning,
      colorError: palette.danger,
      colorBgLayout: palette.canvas,
      colorBgContainer: palette.surface,
      colorBgElevated: palette.elevated,
      colorText: palette.ink,
      colorTextSecondary: palette.muted,
      colorTextPlaceholder: palette.placeholder,
      colorTextDisabled: palette.placeholder,
      colorBorder: palette.border,
      colorBorderSecondary: palette.line,
      colorLink: palette.accent,
      borderRadius: px(rounded.control),
      borderRadiusLG: px(rounded.panel),
      fontFamily: typography.body.fontFamily,
      fontFamilyCode: typography.code.fontFamily,
      fontSize: px(typography.body.fontSize),
      lineHeight: px(typography.body.lineHeight) / px(typography.body.fontSize),
      fontWeightStrong: 600,
    },
    components: {
      Button: { fontWeight: 500, iconGap: px(spacing.icon), defaultShadow: 'none', primaryShadow: '0 2px 4px #123b851a' },
      Table: {
        headerBg: palette.soft, headerColor: palette.muted, headerSplitColor: palette.line,
        rowHoverBg: palette.soft, rowSelectedBg: palette['accent-bg'],
        cellPaddingBlock: px(spacing.filter), cellPaddingInline: px(spacing.section),
      },
      Card: { bodyPadding: px(spacing.panel), headerPadding: px(spacing.panel), headerHeight: 50 },
      Form: { itemMarginBottom: px(spacing.section), labelColor: palette.ink, verticalLabelPadding: '0 0 ' + spacing.icon },
      Modal: { borderRadiusLG: px(rounded.dialog) },
      Segmented: { trackBg: palette.soft, itemSelectedColor: palette.accent },
      Select: { optionSelectedBg: palette['accent-bg'], optionActiveBg: palette.soft },
      Typography: { fontSizeHeading1: px(typography.heading.fontSize), fontSizeHeading2: 23 },
    },
  }
}
