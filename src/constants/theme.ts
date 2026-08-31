export const colors = {
  surface: '#fcf9f8',
  surfaceDim: '#dcd9d9',
  surfaceBright: '#fcf9f8',
  surfaceContainerLowest: '#ffffff',
  surfaceContainerLow: '#f6f3f2',
  surfaceContainer: '#f0eded',
  surfaceContainerHigh: '#eae7e7',
  surfaceContainerHighest: '#e5e2e1',
  onSurface: '#1c1b1b',
  onSurfaceVariant: '#594138',
  inverseSurface: '#313030',
  inverseOnSurface: '#f3f0ef',
  outline: '#8d7166',
  outlineVariant: '#e1bfb3',
  surfaceTint: '#a63b00',
  primary: '#a63b00',
  onPrimary: '#ffffff',
  primaryContainer: '#f26522',
  onPrimaryContainer: '#4f1800',
  inversePrimary: '#ffb599',
  secondary: '#006972',
  onSecondary: '#ffffff',
  secondaryContainer: '#9ff0fb',
  onSecondaryContainer: '#066f79',
  tertiary: '#934b19',
  onTertiary: '#ffffff',
  tertiaryContainer: '#d17c46',
  onTertiaryContainer: '#491e00',
  error: '#ba1a1a',
  onError: '#ffffff',
  errorContainer: '#ffdad6',
  onErrorContainer: '#93000a',
  primaryFixed: '#ffdbce',
  primaryFixedDim: '#ffb599',
  onPrimaryFixed: '#370e00',
  onPrimaryFixedVariant: '#7f2b00',
  secondaryFixed: '#9ff0fb',
  secondaryFixedDim: '#82d3de',
  onSecondaryFixed: '#001f23',
  onSecondaryFixedVariant: '#004f56',
  tertiaryFixed: '#ffdbc9',
  tertiaryFixedDim: '#ffb68c',
  onTertiaryFixed: '#321200',
  onTertiaryFixedVariant: '#753401',
  background: '#fcf9f8',
  onBackground: '#1c1b1b',
  surfaceVariant: '#e5e2e1',
} as const;

export const typography = {
  displayCurrency: {
    fontFamily: 'WorkSans-Bold', // Ajuste conforme a vinculação da sua fonte Work Sans no React Native
    fontSize: 40,
    fontWeight: '700' as const,
    lineHeight: 48,
    letterSpacing: -1,
  },
  headlineLg: {
    fontFamily: 'WorkSans-Bold',
    fontSize: 24,
    fontWeight: '700' as const,
    lineHeight: 32,
  },
  headlineMd: {
    fontFamily: 'WorkSans-SemiBold',
    fontSize: 20,
    fontWeight: '600' as const,
    lineHeight: 28,
  },
  bodyLg: {
    fontFamily: 'WorkSans-Regular',
    fontSize: 18,
    fontWeight: '400' as const,
    lineHeight: 26,
  },
  bodyMd: {
    fontFamily: 'WorkSans-Regular',
    fontSize: 16,
    fontWeight: '400' as const,
    lineHeight: 24,
  },
  labelBold: {
    fontFamily: 'WorkSans-Bold',
    fontSize: 14,
    fontWeight: '700' as const,
    lineHeight: 20,
  },
  mobileAction: {
    fontFamily: 'WorkSans-SemiBold',
    fontSize: 20,
    fontWeight: '600' as const,
    lineHeight: 24,
  },
} as const;

export const rounded = {
  sm: 4,       // 0.25rem = 4px
  default: 8,  // 0.5rem = 8px
  md: 12,      // 0.75rem = 12px
  lg: 16,      // 1rem = 16px
  xl: 24,      // 1.5rem = 24px
  full: 9999,
} as const;

export const spacing = {
  touchTargetMin: 48,
  marginMobile: 20,
  gutter: 12,
  stackSm: 8,
  stackMd: 16,
  stackLg: 24,
} as const;

export const theme = {
  name: 'SmartZunga',
  colors,
  typography,
  rounded,
  spacing,
} as const;

export type Theme = typeof theme;
export default theme;