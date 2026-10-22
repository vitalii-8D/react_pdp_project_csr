import { PostPaymentStatus } from '../enums/payment-status.enum';
import { PostStatus } from '../enums/post-status.enum';
import { UserRole } from '../enums/user-role.enum';
import type { CategoryEntity, CommentEntity, CurrentUser, PostEntity } from '../lib/types';

// Complete, `__typename`-tagged objects shaped exactly like the fragments, so mocked responses
// normalize into the cache the same way real ones do.

export function makeCategory(overrides: Partial<CategoryEntity> & { description?: string | null } = {}) {
  return { __typename: 'CategoryEntity' as const, id: 'cat-1', name: 'Tech', description: null, ...overrides };
}

export function makePost(overrides: Partial<PostEntity> = {}): PostEntity {
  return {
    __typename: 'PostEntity',
    id: 'post-1',
    title: 'Mechanical keyboard',
    content: 'Hot-swappable switches.',
    slug: 'mechanical-keyboard',
    status: PostStatus.Published,
    viewCount: 10,
    readingTimeMinutes: 2,
    commentCount: 0,
    averageRating: null,
    hasBeenPublished: true,
    paymentStatus: PostPaymentStatus.Succeeded,
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    authorId: 'author-1',
    author: {
      __typename: 'UserEntity',
      id: 'author-1',
      name: 'Ada Author',
      email: 'ada@example.com',
      avatar: null,
    },
    categories: [{ __typename: 'CategoryEntity', id: 'cat-1', name: 'Tech' }],
    openGraphMetadata: null,
    postImage: null,
    ...overrides,
  };
}

export function makeUser(overrides: Partial<CurrentUser> = {}): CurrentUser {
  return {
    __typename: 'UserEntity',
    id: 'user-1',
    email: 'bob@example.com',
    name: 'Bob Buyer',
    age: null,
    role: UserRole.User,
    city: null,
    latitude: null,
    longitude: null,
    isOnline: true,
    createdAt: '2026-01-01T10:00:00.000Z',
    avatar: null,
    ...overrides,
  };
}

export function makeComment(overrides: Partial<CommentEntity> = {}): CommentEntity {
  return {
    __typename: 'CommentEntity',
    id: 'comment-1',
    content: 'Love it',
    rating: 5,
    postId: 'post-1',
    authorId: 'user-1',
    createdAt: '2026-01-02T10:00:00.000Z',
    updatedAt: '2026-01-02T10:00:00.000Z',
    author: { __typename: 'UserEntity', id: 'user-1', name: 'Bob Buyer', avatar: null },
    ...overrides,
  };
}
