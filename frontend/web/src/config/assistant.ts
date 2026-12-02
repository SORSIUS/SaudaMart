import { AssistantClient } from '@saudamart/core/assistant/AssistantClient';
import { client } from './client';

const url = import.meta.env.VITE_ASSISTANT_URL;
export const assistant = client && url ? new AssistantClient(client, url) : undefined;
