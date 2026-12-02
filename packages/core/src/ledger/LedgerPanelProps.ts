import type { LedgerRepository } from './LedgerRepository.ts';

export type LedgerPanelProps = {
  schemeId: string;
  userId: string;
  members: { user_id: string; display_name: string }[];
} & (
  { repository: LedgerRepository; owner: boolean }
  | { repository: Pick<LedgerRepository, 'list'>; owner: false }
);
