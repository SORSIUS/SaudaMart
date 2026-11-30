import type { AssistantClient } from '@rotating-savings-ledger/core/assistant/AssistantClient';
import { useAssistant } from '@rotating-savings-ledger/core/assistant/useAssistant';

export function AssistantPanel({ client, schemeId }: { client: AssistantClient; schemeId: string }) {
  const { question, setQuestion, answer, message, busy, ask } = useAssistant(client, schemeId);

  return <form onSubmit={event => {
    event.preventDefault();
    void ask();
  }}>
    <h3>Ledger assistant</h3>
    <label>Question about the latest 12 rounds
      <input value={question} onChange={event => setQuestion(event.target.value)} maxLength={500} required />
    </label>
    <button disabled={busy || !question.trim()}>{busy ? 'Checking ledger…' : 'Ask the assistant'}</button>
    <p role="status">{message || answer}</p>
  </form>;
}
