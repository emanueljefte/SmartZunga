import { theme } from '@/src/constants/theme';
import { ReactNode, useEffect, useState } from 'react';
import {
  Keyboard,
  KeyboardEvent,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Largura máxima do cartão (tablets). */
  maxWidth?: number;
  /** false = tocar fora não fecha (formulários com dados por guardar). */
  dismissOnBackdrop?: boolean;
};

/**
 * PADRÃO ÚNICO de modal do SmartZunga: cartão centrado no ecrã, nunca colado
 * à base (onde os botões de navegação do telemóvel o tapavam).
 *
 * Teclado: em vez de KeyboardAvoidingView (que dentro de um Modal no Android
 * entra em ciclo "sobe/desce" porque a janela também redimensiona), o cartão
 * só muda UMA vez ao abrir o teclado — passa para o topo e limita a altura ao
 * espaço livre. Sem medir o layout, não há como entrar em loop.
 *
 * Sem TouchableWithoutFeedback à volta: ele roubava o gesto de rolagem das
 * listas (ex: escolher categoria). O fundo é um Pressable irmão do cartão.
 */
export function CenteredModal({ visible, onClose, children, maxWidth = 420, dismissOnBackdrop = true }: Props) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    if (!visible) {
      setKeyboardHeight(0);
      return;
    }
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, (e: KeyboardEvent) => setKeyboardHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener(hideEvt, () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [visible]);

  const keyboardOpen = keyboardHeight > 0;
  const margin = 16;
  const availableHeight = windowHeight - insets.top - insets.bottom - margin * 2 - (keyboardOpen ? keyboardHeight - insets.bottom : 0);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.overlay,
          {
            justifyContent: keyboardOpen ? 'flex-start' : 'center',
            paddingTop: insets.top + margin,
            paddingBottom: insets.bottom + margin,
          },
        ]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={dismissOnBackdrop ? onClose : Keyboard.dismiss}
          accessibilityLabel="Fechar"
        />
        <View style={[styles.card, { maxWidth, maxHeight: Math.max(220, availableHeight) }]}>{children}</View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  card: {
    width: '100%',
    backgroundColor: theme.colors.surfaceContainerLowest,
    borderRadius: 20,
    padding: 20,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
  },
});
