import { Keyboard, View, ViewProps } from 'react-native';

/**
 * Toca fora de um campo → fecha o teclado.
 * Não usa TouchableWithoutFeedback: esse componente "agarra" o toque e atrapalha a rolagem
 * dos ScrollView lá dentro. Aqui o toque só dispara o fecho do teclado e deixa o filho
 * (ScrollView, botão, campo) ficar com o gesto.
 */
export function DismissKeyboardView({ children, style }: ViewProps) {
  return (
    <View
      style={[{ flex: 1 }, style]}
      onStartShouldSetResponder={() => {
        Keyboard.dismiss();
        return false;
      }}
    >
      {children}
    </View>
  );
}
