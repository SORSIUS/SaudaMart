import { AssistantClient } from '@rotating-savings-ledger/core/assistant/AssistantClient';
import { client } from './client';

const url = process.env.EXPO_PUBLIC_ASSISTANT_URL;
export const assistant = client && url ? new AssistantClient(client, url) : undefined;
