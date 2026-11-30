import { useState } from 'react';
import { errorMessage } from '../auth/errorMessage.ts';
import type { AssistantClient } from './AssistantClient.ts';

export function useAssistant(client: AssistantClient, schemeId: string) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function ask() {
    setMessage('');
    setAnswer('');
    setBusy(true);
    try {
      setAnswer(await client.ask(schemeId, question));
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return { question, setQuestion, answer, message, busy, ask };
}
