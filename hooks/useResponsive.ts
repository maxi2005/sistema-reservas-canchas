import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const BASE_WIDTH = 375;

export function useResponsive() {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const scale = (size: number) => (width / BASE_WIDTH) * size;
  const moderate = (size: number, factor = 0.45) =>
    size + (scale(size) - size) * factor;

  const isSmall = width < 360;
  const isCompact = width < 400;
  /** Pie con precio + botón en columna (evita que el botón se corte en Android). */
  const footerStacked = isCompact || fontScale > 1.12;

  return {
    width,
    height,
    fontScale,
    insets,
    scale,
    moderate,
    isSmall,
    isCompact,
    footerStacked,
    screenPadding: moderate(20),
    footerPaddingBottom: Math.max(insets.bottom, 12),
    headerPaddingTop: Math.max(insets.top, 8),
    tabBarHeight: moderate(56) + Math.max(insets.bottom, 8),
    heroImageHeight: Math.min(moderate(240), height * 0.3),
    listBottomPad: moderate(56) + Math.max(insets.bottom, 8) + moderate(16),
  };
}

/** Ancho de tarjeta en grilla de N columnas con padding horizontal. */
export function gridItemWidth(
  screenWidth: number,
  columns: number,
  horizontalPad: number,
  gap: number
): number {
  return (screenWidth - horizontalPad * 2 - gap * (columns - 1)) / columns;
}
