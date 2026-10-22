import { useParams } from 'react-router-dom';

import { useChatRoom } from '../hooks/useChatRoom';
import { ChatWindowV2 } from '../components/ChatWindowV2';
import { ErrorMessage, PageSkeleton } from '../components/PageStatus';

export default function ChatV2RoomPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const { room, error, currentUserId, isAdmin } = useChatRoom(roomId);

  if (error) {
    return <ErrorMessage message={error} />;
  }

  if (!room || !currentUserId) {
    return <PageSkeleton />;
  }

  return (
    // Keyed by room: switching rooms remounts the window, so its local state (drafts, presence)
    // starts fresh instead of being reset in an effect.
    <ChatWindowV2 key={room.id} room={room} currentUserId={currentUserId} isAdmin={isAdmin} />
  );
}
