import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client/react';

import { CategoriesDocument, CreatePostDocument, PublishPostDocument } from '../graphql/__generated__/graphql';
import { parsePostFormInput } from '../lib/post-form';
import { redirectToCheckout } from '../lib/checkout';
import { errorMessage } from '../lib/error-message';
import { paths } from '../lib/paths';
import { PostStatus } from '../enums/post-status.enum';
import { PostForm } from '../components/PostForm';
import { useAuth } from '../context/AuthContext';

export default function MyPostsNewPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: categoriesData, error: categoriesError } = useQuery(CategoriesDocument);
  const categories = categoriesData?.categories ?? [];
  const loadError = categoriesError && errorMessage(categoriesError, 'Could not load categories.');
  const [createPost] = useMutation(CreatePostDocument);
  const [publishPost] = useMutation(PublishPostDocument);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  async function handleSubmit(formData: FormData) {
    if (!user) {
      return;
    }
    setPending(true);
    setError(undefined);
    try {
      const input = parsePostFormInput(formData, categories);
      const publishing = input.status === PostStatus.Published;

      const { data } = await createPost({
        variables: { createPostInput: { ...input, status: publishing ? PostStatus.Draft : input.status } },
      });
      const postId = data?.createPost.id;

      if (publishing && postId) {
        const { data: publishData } = await publishPost({ variables: { postId } });
        const checkoutUrl = publishData?.publishPost.checkoutUrl;
        if (checkoutUrl) {
          await redirectToCheckout(checkoutUrl);

          return;
        }
      }

      navigate(paths.myPosts());
    } catch (submitError) {
      setError(errorMessage(submitError, 'Could not create the post.'));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-black tracking-tight text-slate-900">Create Post</h1>
        <p className="text-slate-500 mt-1">Share something new with the community.</p>
      </div>

      <PostForm
        categories={categories}
        error={error ?? loadError}
        pending={pending}
        cancelTo={paths.myPosts()}
        submitLabel="Save Changes"
        onSubmit={handleSubmit}
      />
    </div>
  );
}
