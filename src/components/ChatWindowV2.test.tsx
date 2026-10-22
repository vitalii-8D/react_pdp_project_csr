import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  ChatMessageAddedDocument,
  ChatRoomMessagesDocument,
  ChatRoomPresenceDocument,
} from '../graphql/__generated__/graphql';
import { ChatPresenceEventType } from '../enums/chat-presence-event-type.enum';
import type { ChatMessageEntity, ChatRoomEntity } from '../lib/types';
import { makeUser } from '../test/fixtures';
import { renderWithProviders } from '../test/render';
import { ChatWindowV2 } from './ChatWindowV2';

const room: ChatRoomEntity = {
  __typename: 'ChatRoomEntity',
  id: 'room-1',
  name: 'General',
  description: null,
  isDirect: false,
  participants: [],
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-01T10:00:00.000Z',
};

function message(id: string, text: string, userId = 'user-2', name = 'Carol'): ChatMessageEntity {
  return {
    __typename: 'ChatMessageEntity',
    id,
    message: text,
    userId,
    user: { __typename: 'UserEntity', id: userId, name, email: `${name.toLowerCase()}@example.com` },
    roomId: 'room-1',
    createdAt: '2026-01-01T10:00:00.000Z',
    isAdminBroadcast: false,
    attachments: [],
  };
}

describe('ChatWindowV2', () => {
  it('appends messages pushed by the chatMessageAdded subscription and shows presence events', async () => {
    renderWithProviders(<ChatWindowV2 room={room} currentUserId="user-1" isAdmin={false} />, {
      user: makeUser(),
      mocks: [
        {
          request: { query: ChatRoomMessagesDocument, variables: { roomId: 'room-1' } },
          result: { data: { chatRoomMessages: [message('m1', 'Morning!')] } },
        },
        {
          request: { query: ChatMessageAddedDocument, variables: { roomId: 'room-1' } },
          delay: 50,
          result: { data: { chatMessageAdded: message('m2', 'Anyone tried the new keyboard?') } },
        },
        {
          request: { query: ChatRoomPresenceDocument, variables: { roomId: 'room-1' } },
          delay: 50,
          result: {
            data: {
              chatRoomPresence: {
                __typename: 'ChatPresenceEvent',
                type: ChatPresenceEventType.Joined,
                roomId: 'room-1',
                userId: 'user-3',
                userName: 'Dave',
              },
            },
          },
        },
      ],
    });

    // History from the query first...
    expect(await screen.findByText('Morning!')).toBeInTheDocument();
    // ...then the subscription's message is merged into the same cached list.
    expect(await screen.findByText('Anyone tried the new keyboard?')).toBeInTheDocument();
    expect(screen.getByText('Morning!')).toBeInTheDocument();
    expect(await screen.findByText('Dave joined the room')).toBeInTheDocument();
  });
});
