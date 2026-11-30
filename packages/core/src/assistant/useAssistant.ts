import { useState } from 'react';
import { errorMessage } from '../auth/errorMessage.ts';
import type { AssistantClient, AssistantResult } from './AssistantClient.ts';

export function useAssistant(client: AssistantClient, schemeId: string) {
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState<AssistantResult>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function ask(reviewLatest = false) {
    setMessage('');
    setResult(undefined);
    setBusy(true);
    try {
      const input = reviewLatest ? 'Review the latest round and explain what is needed before recording a payout.' : question;
      setResult(await client.ask(schemeId, input, reviewLatest));
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return { question, setQuestion, result, message, busy, ask };
}
