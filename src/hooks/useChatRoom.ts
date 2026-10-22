import { skipToken, useQuery } from '@apollo/client/react';

import { useAuth } from '../context/AuthContext';
import { ChatRoomDocument } from '../graphql/__generated__/graphql';
import { UserRole } from '../enums/user-role.enum';
import { errorMessage } from '../lib/error-message';

// Shared by ChatRoomPage and ChatV2RoomPage: the room itself and the viewer's identity. Each
// transport loads its own message history (Socket.IO chat once via HTTP, Chat V2 as a live query
// kept current by a subscription).
export function useChatRoom(roomId: string | undefined) {
  const { token, user } = useAuth();
  const { data, error } = useQuery(ChatRoomDocument, roomId ? { variables: { id: roomId } } : skipToken);

  return {
    token,
    room: data?.chatRoom ?? null,
    error: error && errorMessage(error, 'Could not load the chat room.'),
    currentUserId: user?.id,
    isAdmin: user?.role === UserRole.Admin,
  };
}
