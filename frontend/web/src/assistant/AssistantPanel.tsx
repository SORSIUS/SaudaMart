import { reviewStatusLabel, type AssistantClient } from '@rotating-savings-ledger/core/assistant/AssistantClient';
import { useAssistant } from '@rotating-savings-ledger/core/assistant/useAssistant';
import { formatPKR } from '@rotating-savings-ledger/core/schemes/formatPKR';

export function AssistantPanel({ client, schemeId }: { client: AssistantClient; schemeId: string }) {
  const { question, setQuestion, result, message, busy, ask } = useAssistant(client, schemeId);
  const review = result?.review;
  return <div className="assistant-panel">
    <div className="section-heading">
      <h3>Ledger assistant</h3>
      <button type="button" disabled={busy} onClick={() => void ask(true)}>Review latest round</button>
    </div>
    <form onSubmit={event => {
      event.preventDefault();
      void ask();
    }}>
      <label>Question about the latest 12 rounds
        <input value={question} onChange={event => setQuestion(event.target.value)} maxLength={500} required />
      </label>
      <button className="secondary" disabled={busy || !question.trim()}>Ask the assistant</button>
    </form>
    <p role="status">{busy ? 'Checking the ledger and operating guide…' : message}</p>
    {result && <div className="review-result" role="region" aria-label="Ledger assistant result" aria-live="polite">
      {review && 'collected' in review && <>
        <div className="section-heading">
          <h4>Round {review.round_no} review</h4>
          <span className="round-status" data-status={reviewStatusLabel[review.status]}>{reviewStatusLabel[review.status]}</span>
        </div>
        <dl className="review-totals">
          <div><dt>Collected</dt><dd>{formatPKR(Number(review.collected))}</dd></div>
          <div><dt>Outstanding</dt><dd>{formatPKR(Number(review.outstanding))}</dd></div>
          <div><dt>Contributions recorded</dt><dd>{review.paid} of {review.participants}</dd></div>
        </dl>
      </>}
      <p className="assistant-answer">{result.answer}</p>
      {result.sources.length > 0 && <details className="assistant-sources">
        <summary>Operating guide sources ({result.sources.length})</summary>
        {result.sources.map(source => <div key={source.id}><h4>{source.title}</h4><p>{source.excerpt}</p></div>)}
      </details>}
    </div>}
  </div>;
}
