import { useState } from 'react';
import { Button, Share, Text, View } from 'react-native';

export function InvitationCode({ code }: { code: string }) {
  const [message, setMessage] = useState('');

  async function share() {
    setMessage('');
    try {
      await Share.share({ message: `Join my group in Rotating-Savings-Ledger with this single-use invitation code: ${code}` });
    } catch {
      setMessage('Select the code above and copy it manually.');
    }
  }

  return <View style={{ gap: 8 }}>
    <Text selectable>Share this single-use code within 24 hours {code}</Text>
    <Button title="Share invitation code" onPress={share} />
    {message !== '' && <Text accessibilityLiveRegion="polite">{message}</Text>}
  </View>;
}
