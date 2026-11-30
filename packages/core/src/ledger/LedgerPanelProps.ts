import type { LedgerRepository } from './LedgerRepository.ts';

export type LedgerPanelProps = {
  repository: LedgerRepository;
  schemeId: string;
  userId: string;
  owner: boolean;
  members: { user_id: string; display_name: string }[];
};
