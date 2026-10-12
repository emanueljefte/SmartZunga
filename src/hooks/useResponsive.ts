import { useWindowDimensions } from 'react-native';

// Ecrã de referência base (ex: iPhone 13 / ecrã padrão ~390px)
const BASE_WIDTH = 390;

export function useResponsive() {
  const { width, height } = useWindowDimensions();

  // Fator de escala proporcional
  const scale = width / BASE_WIDTH;

  // Função para escalar tamanhos de fonte ou ícones de forma suave
  const scaleSize = (size: number, factor = 0.5) => {
    return Math.round(size + (size * scale - size) * factor);
  };

  return {
    width,
    height,
    isSmallScreen: width < 360,    // Ex: iPhones SE, telemóveis compactos
    isMediumScreen: width >= 360 && width < 480, // Telemóveis padrão
    isTablet: width >= 768,         // Tablets / ecrãs grandes
    scaleSize,
  };
}