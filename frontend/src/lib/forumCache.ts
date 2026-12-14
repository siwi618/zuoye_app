import type { QueryClient } from '@tanstack/react-query'
import {
  createComment,
  deleteComment,
  listComments,
  toggleCommentLike,
  type PostRead,
} from '@/api/forum'
import type { CommentSource } from '@/components/comments/CommentSection'

// Helpers for optimistic updates: patch a post in every cached
// query that holds it, so the detail page and the lists stay in sync without
// waiting for a refetch.

export function patchPost(
  qc: QueryClient,
  postId: string,
  patch: (post: PostRead) => PostRead,
): void {
  qc.setQueryData<PostRead>(['forum-post', postId], (old) => (old ? patch(old) : old))
  qc.setQueriesData<PostRead[]>({ queryKey: ['forum-posts'] }, (list) =>
    list?.map((p) => (p.id === postId ? patch(p) : p)),
  )
}

export function findPostInLists(qc: QueryClient, postId: string): PostRead | undefined {
  for (const [, list] of qc.getQueriesData<PostRead[]>({ queryKey: ['forum-posts'] })) {
    const hit = list?.find((p) => p.id === postId)
    if (hit) return hit
  }
  return undefined
}

// Snapshot everything the forum mutations touch, for rollback on error.
export function snapshotForum(qc: QueryClient, postId: string) {
  const saved = [
    ...qc.getQueriesData({ queryKey: ['forum-post', postId] }),
    ...qc.getQueriesData({ queryKey: ['forum-posts'] }),
    ...qc.getQueriesData({ queryKey: ['forum-comments', postId] }),
  ]
  return () => {
    for (const [key, data] of saved) qc.setQueryData(key, data)
  }
}

// The comment section under a post.
export function forumComments(postId: string): CommentSource {
  return {
    key: ['forum-comments', postId],
    list: (sort) => listComments(postId, sort),
    create: (body, mediaIds, replyToId) => createComment(postId, body, mediaIds, replyToId),
    remove: deleteComment,
    like: toggleCommentLike,
    snapshot: (qc) => snapshotForum(qc, postId),
    bumpCount: (qc, delta) =>
      patchPost(qc, postId, (p) => ({ ...p, comment_count: p.comment_count + delta })),
  }
}
