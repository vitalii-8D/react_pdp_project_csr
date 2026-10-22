import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@apollo/client/react';

import {
  CategoriesDocument,
  PostDocument,
  PublishPostDocument,
  UpdatePostDocument,
} from '../graphql/__generated__/graphql';
import { parsePostFormInput } from '../lib/post-form';
import { redirectToCheckout } from '../lib/checkout';
import { errorMessage } from '../lib/error-message';
import { paths } from '../lib/paths';
import { PostStatus } from '../enums/post-status.enum';
import { PostForm } from '../components/PostForm';
import { ErrorMessage, PageSkeleton } from '../components/PageStatus';
import { useAuth } from '../context/AuthContext';

export default function MyPostEditPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { postId = '' } = useParams();
  // `network-only`: the form is seeded once from this data, so it must be the server's latest
  // version rather than a possibly stale cached copy.
  const { data: postData, error: postError } = useQuery(PostDocument, {
    variables: { id: postId },
    fetchPolicy: 'network-only',
  });
  const { data: categoriesData, error: categoriesError } = useQuery(CategoriesDocument);
  const [updatePost] = useMutation(UpdatePostDocument);
  const [publishPost] = useMutation(PublishPostDocument);
  const queryError = postError ?? categoriesError;
  const loadError = queryError && errorMessage(queryError, 'Could not load the post.');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  if (loadError) {
    return <ErrorMessage message={loadError} />;
  }

  if (!postData || !categoriesData || !user) {
    return <PageSkeleton />;
  }

  const { post } = postData;
  const { categories } = categoriesData;

  if (post.author.id !== user.id) {
    return <Navigate to={paths.myPosts()} replace />;
  }

  async function handleSubmit(formData: FormData) {
    if (!user) {
      return;
    }
    setPending(true);
    setError(undefined);
    try {
      const input = parsePostFormInput(formData, categories);
      const publishing = input.status === PostStatus.Published;

      await updatePost({
        variables: { updatePostInput: { id: postId, ...input, status: publishing ? undefined : input.status } },
      });

      if (publishing) {
        const { data } = await publishPost({ variables: { postId } });
        const checkoutUrl = data?.publishPost.checkoutUrl;
        if (checkoutUrl) {
          await redirectToCheckout(checkoutUrl);

          return;
        }
      }

      navigate(paths.myPosts());
    } catch (submitError) {
      setError(errorMessage(submitError, 'Could not update the post.'));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-black tracking-tight text-slate-900">Edit Post</h1>
        <p className="text-slate-500 mt-1">Update your post and save your changes.</p>
      </div>

      <PostForm
        categories={categories}
        defaultValues={{
          title: post.title,
          content: post.content,
          slug: post.slug,
          status: post.status,
          categoryIds: post.categories?.map((category) => category.id) ?? [],
          image: post.postImage
            ? {
                key: post.postImage.key,
                url: post.postImage.url,
                mimeType: post.postImage.mimeType,
                sizeBytes: post.postImage.sizeBytes,
                originalFileName: post.postImage.originalFileName,
                altText: post.postImage.altText ?? undefined,
              }
            : undefined,
        }}
        error={error}
        pending={pending}
        cancelTo={paths.myPosts()}
        submitLabel="Save Changes"
        onSubmit={handleSubmit}
      />
    </div>
  );
}
