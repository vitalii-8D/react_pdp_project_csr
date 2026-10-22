import { skipToken, useQuery } from '@apollo/client/react';
import { useParams } from 'react-router-dom';

import { useChatRoom } from '../hooks/useChatRoom';
import { ChatRoomMessagesDocument } from '../graphql/__generated__/graphql';
import { SERVER_URL } from '../lib/config';
import { errorMessage } from '../lib/error-message';
import { ChatWindow } from '../components/ChatWindow';
import { ErrorMessage, PageSkeleton } from '../components/PageStatus';

export default function ChatRoomPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const { token, room, error, currentUserId, isAdmin } = useChatRoom(roomId);
  // History always comes from this HTTP query: the socket's `joinedRoom` payload also carries
  // messages, but the backend loads them without attachments. `network-only` because ChatWindow
  // only reads it as initial state - later messages arrive over the socket, not into the cache.
  const { data: messagesData, error: messagesError } = useQuery(
    ChatRoomMessagesDocument,
    roomId ? { variables: { roomId }, fetchPolicy: 'network-only' } : skipToken,
  );

  if (error || messagesError) {
    return <ErrorMessage message={error ?? errorMessage(messagesError, 'Could not load messages.')} />;
  }

  if (!room || !messagesData || !token || !currentUserId) {
    return <PageSkeleton />;
  }

  return (
    // Keyed by room: switching rooms remounts the window, so its local state (messages, drafts,
    // presence) starts fresh from props instead of being reset in an effect.
    <ChatWindow
      key={room.id}
      socketUrl={SERVER_URL}
      token={token}
      room={room}
      messages={messagesData.chatRoomMessages}
      currentUserId={currentUserId}
      isAdmin={isAdmin}
    />
  );
}
