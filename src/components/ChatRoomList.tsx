import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client/react';

import { useAuth } from '../context/AuthContext';
import { ChatRoomFieldsFragmentDoc, ChatRoomsDocument, CreateChatRoomDocument } from '../graphql/__generated__/graphql';
import { ChatFormField } from '../enums/chat-form-field.enum';
import { UserRole } from '../enums/user-role.enum';
import { errorMessage } from '../lib/error-message';
import { Card } from './Card';
import { Button } from './Button';
import { TextField } from './TextField';
import { UserSearch } from './UserSearch';
import { ErrorMessage, PageSkeleton } from './PageStatus';

interface ChatRoomListProps {
  title: string;
  subtitle: string;
  roomPath: (id: string) => string;
  // Loads the room page chunk (and its transport library) on hover/focus of a room link.
  preloadRoom: () => unknown;
  formIdPrefix: string;
}

// Shared by ChatPage (Socket.IO) and ChatV2Page (GraphQL subscriptions) - the two transports
// render an identical room list / DM search / room-creation form over the same rooms, differing
// only in copy and the room link target.
export function ChatRoomList({ title, subtitle, roomPath, preloadRoom, formIdPrefix }: ChatRoomListProps) {
  const { user } = useAuth();
  // One request for both lists (`chatRooms` + `myDirectMessageRooms` are two root fields of the
  // same query). `cache-and-network` shows the cached rooms at once and picks up new ones.
  const { data, error: queryError } = useQuery(ChatRoomsDocument, { fetchPolicy: 'cache-and-network' });
  const loadError = queryError && errorMessage(queryError, 'Could not load chat rooms.');
  const [createChatRoom] = useMutation(CreateChatRoomDocument);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const isAdmin = user?.role === UserRole.Admin;

  async function handleCreateRoom(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin) {
      return;
    }

    const form = event.currentTarget;
    const formData = new FormData(form);
    const name = String(formData.get(ChatFormField.Name) ?? '').trim();
    const description = String(formData.get(ChatFormField.Description) ?? '').trim();

    setPending(true);
    setError(undefined);
    try {
      await createChatRoom({
        variables: { createRoomInput: { name, ...(description && { description }) } },
        // Add the new room to the cached `chatRooms` list - writeFragment normalizes it and returns
        // the reference to append.
        update(cache, { data: created }) {
          if (!created) {
            return;
          }
          cache.modify({
            fields: {
              chatRooms(existing, { readField }) {
                const roomRef = cache.writeFragment({
                  data: created.createChatRoom,
                  fragment: ChatRoomFieldsFragmentDoc,
                  fragmentName: 'ChatRoomFields',
                });
                const list = existing as readonly { __ref: string }[];
                if (!roomRef || list.some((ref) => readField('id', ref) === created.createChatRoom.id)) {
                  return list;
                }

                return [...list, roomRef];
              },
            },
          });
        },
      });
      form.reset();
    } catch (submitError) {
      setError(errorMessage(submitError, 'Could not create the room.'));
    } finally {
      setPending(false);
    }
  }

  if (!user) {
    return null;
  }

  const rooms = data?.chatRooms ?? [];
  const directRooms = data?.myDirectMessageRooms ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-black tracking-tight text-slate-900">{title}</h1>
        <p className="text-slate-500 mt-1">{subtitle}</p>
      </div>

      {loadError && <ErrorMessage message={loadError} />}
      {!data && !loadError && <PageSkeleton />}

      {!data ? null : rooms.length === 0 ? (
        <Card className="p-12 text-center">
          <p className="text-slate-400 text-lg">No chat rooms yet.</p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {rooms.map((room) => (
            <Link key={room.id} to={roomPath(room.id)} onMouseEnter={preloadRoom} onFocus={preloadRoom}>
              <Card className="p-5 h-full hover:border-blue-200 hover:shadow-md transition-all">
                <h2 className="font-bold text-slate-900">{room.name}</h2>
                {room.description && <p className="text-sm text-slate-500 mt-1">{room.description}</p>}
              </Card>
            </Link>
          ))}
        </div>
      )}

      <div className="space-y-4">
        <div>
          <h2 className="text-xl font-black tracking-tight text-slate-900">Direct Messages</h2>
          <p className="text-slate-500 text-sm mt-1">Search for a user to start a private conversation.</p>
        </div>

        <UserSearch roomPath={roomPath} />

        {directRooms.length > 0 && (
          <div className="space-y-3">
            {directRooms.map((room) => {
              const otherParticipant = room.participants.find((participant) => participant.id !== user.id);

              return (
                <Link key={room.id} to={roomPath(room.id)} onMouseEnter={preloadRoom} onFocus={preloadRoom}>
                  <Card className="p-4 hover:border-blue-200 hover:shadow-md transition-all">
                    <h3 className="font-bold text-slate-900">{otherParticipant?.name ?? room.name}</h3>
                    {otherParticipant && <p className="text-sm text-slate-500">{otherParticipant.email}</p>}
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {isAdmin && (
        <Card className="p-6 space-y-4">
          <h2 className="font-bold text-slate-900">Create a room</h2>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <form onSubmit={handleCreateRoom} className="space-y-4">
            <TextField id={`${formIdPrefix}-room-name`} name={ChatFormField.Name} label="Name" required />
            <TextField
              id={`${formIdPrefix}-room-description`}
              name={ChatFormField.Description}
              label="Description (optional)"
            />
            <Button type="submit" disabled={pending}>
              {pending ? 'Creating...' : 'Create room'}
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
