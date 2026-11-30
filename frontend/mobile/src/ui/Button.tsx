import { Pressable, Text } from 'react-native';
import { palette, ui } from './theme';

export function Button({ title, onPress, disabled = false, variant = 'primary' }: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
}) {
  const primary = variant === 'primary';
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
    onPress={onPress} style={({ pressed }) => [
      ui.button, primary ? ui.primaryButton : ui.secondaryButton,
      (pressed || disabled) && { opacity: disabled ? .55 : .8 }
    ]}>
    <Text style={[ui.buttonText, { color: primary ? '#ffffff' : palette.teal }]}>{title}</Text>
  </Pressable>;
}
