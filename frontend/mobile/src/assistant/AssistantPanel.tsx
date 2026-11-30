import { Button } from '../ui/Button';
import { ui } from '../ui/theme';
import { Text, TextInput, View } from 'react-native';
import { reviewStatusLabel, type AssistantClient } from '@rotating-savings-ledger/core/assistant/AssistantClient';
import { useAssistant } from '@rotating-savings-ledger/core/assistant/useAssistant';
import { formatPKR } from '@rotating-savings-ledger/core/schemes/formatPKR';

export function AssistantPanel({ client, schemeId }: { client: AssistantClient; schemeId: string }) {
  const { question, setQuestion, result, message, busy, ask } = useAssistant(client, schemeId);
  const review = result?.review;

  return <View style={ui.card}>
    <Text accessibilityRole="header" style={ui.heading}>Ledger assistant</Text>
    <Button title="Review latest round" disabled={busy} onPress={() => void ask(true)} />
    <TextInput style={ui.input} accessibilityLabel="Question about the latest 12 rounds" placeholder="Question about the latest 12 rounds" value={question} onChangeText={setQuestion} maxLength={500} />
    <Button variant="secondary" title="Ask the assistant" disabled={busy || !question.trim()} onPress={() => void ask()} />
    {(busy || message) && <Text style={ui.quiet} accessibilityLiveRegion="polite">{busy ? 'Checking the ledger and operating guide…' : message}</Text>}
    {result && <View style={ui.dues} accessibilityLiveRegion="polite">
      {review && 'collected' in review && <>
        <Text accessibilityRole="header" style={ui.heading}>Round {review.round_no} review</Text>
        <Text style={ui.strong}>{reviewStatusLabel[review.status]}</Text>
        <Text style={ui.body}>Collected {formatPKR(Number(review.collected))}</Text>
        <Text style={ui.body}>Outstanding {formatPKR(Number(review.outstanding))}</Text>
        <Text style={ui.quiet}>{review.paid} of {review.participants} contributions recorded</Text>
      </>}
      <Text style={ui.body} selectable>{result.answer}</Text>
      {result.sources.length > 0 && <Text accessibilityRole="header" style={ui.heading}>Operating guide sources</Text>}
      {result.sources.map(source => <View key={source.id} style={ui.ledgerRow}>
        <Text style={ui.strong}>{source.title}</Text><Text style={ui.quiet}>{source.excerpt}</Text>
      </View>)}
    </View>}
  </View>;
}
