import { Keyboard, TouchableWithoutFeedback, View, ViewProps } from 'react-native';

export function DismissKeyboardView({ children, style }: ViewProps) {
  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
      <View style={[{ flex: 1 }, style]}>{children}</View>
    </TouchableWithoutFeedback>
  );
}