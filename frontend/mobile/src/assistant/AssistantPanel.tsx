import { Button } from '../ui/Button';
import { ui } from '../ui/theme';
import { Text, TextInput, View } from 'react-native';
import type { AssistantClient } from '@rotating-savings-ledger/core/assistant/AssistantClient';
import { useAssistant } from '@rotating-savings-ledger/core/assistant/useAssistant';

export function AssistantPanel({ client, schemeId }: { client: AssistantClient; schemeId: string }) {
  const { question, setQuestion, answer, message, busy, ask } = useAssistant(client, schemeId);

  return <View style={ui.card}>
    <Text accessibilityRole="header" style={ui.heading}>Ledger assistant</Text>
    <TextInput style={ui.input} accessibilityLabel="Question about the latest 12 rounds" placeholder="Question about the latest 12 rounds" value={question} onChangeText={setQuestion} maxLength={500} />
    <Button title={busy ? 'Checking ledger…' : 'Ask the assistant'} disabled={busy || !question.trim()} onPress={ask} />
    <Text accessibilityLiveRegion="polite" selectable>{message || answer}</Text>
  </View>;
}
