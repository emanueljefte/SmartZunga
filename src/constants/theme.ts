// constants/theme.ts

export const colors = {
  // Superfícies (fundo claro off-white e cartões brancos/suaves)
  surface: '#FCF9F8',
  surfaceDim: '#E8E4E3',
  surfaceBright: '#FFFFFF',
  surfaceContainerLowest: '#FFFFFF',
  surfaceContainerLow: '#F8F4F3',
  surfaceContainer: '#F2EEED',
  surfaceContainerHigh: '#ECE8E7',
  surfaceContainerHighest: '#E6E2E1',
  surfaceVariant: '#E1E5E6',
  background: '#FCF9F8',

  // Texto
  onSurface: '#14181A',
  onSurfaceVariant: '#404B50',
  onBackground: '#14181A',
  inverseSurface: '#14181A',
  inverseOnSurface: '#FCF9F8',

  // Bordas e Divisores
  outline: '#707E83',
  // Texto de exemplo dos inputs: bem mais claro que o texto escrito, para não parecer preenchido.
  placeholder: '#A9B2B6',
  outlineVariant: '#C0C8CC',
  surfaceTint: '#F2A93B',

  // Primária — Dourado (#F2A93B)
  primary: '#F2A93B',
  onPrimary: '#14181A',
  primaryContainer: '#FFF1D6',
  onPrimaryContainer: '#3D2800',
  inversePrimary: '#F2A93B',
  primaryFixed: '#FFE2A8',
  primaryFixedDim: '#F2A93B',
  onPrimaryFixed: '#2B1B00',
  onPrimaryFixedVariant: '#7A5200',

  // Secundária — Verde (#1F9D55)
  secondary: '#1F9D55',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#D1F2DE',
  onSecondaryContainer: '#0B3A1F',
  secondaryFixed: '#B7EBCB',
  secondaryFixedDim: '#6FD39A',
  onSecondaryFixed: '#00210F',
  onSecondaryFixedVariant: '#167A44',

  // Terciária — Dourado (destaque complementar)
  tertiary: '#F2A93B',
  onTertiary: '#14181A',
  tertiaryContainer: '#FFF1D6',
  onTertiaryContainer: '#3D2800',
  tertiaryFixed: '#FFE2A8',
  tertiaryFixedDim: '#F2A93B',
  onTertiaryFixed: '#2B1B00',
  onTertiaryFixedVariant: '#7A5200',

  // Erro — Terracota (#E4572E)
  error: '#E4572E',
  onError: '#FFFFFF',
  errorContainer: '#FCD8CE',
  onErrorContainer: '#3D1207',
} as const;

export const typography = {
  displayCurrency: {
    fontFamily: 'WorkSans-Bold',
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
  sm: 4,       // 4px
  default: 8,  // 8px
  md: 12,      // 12px
  lg: 16,      // 16px
  xl: 24,      // 24px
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