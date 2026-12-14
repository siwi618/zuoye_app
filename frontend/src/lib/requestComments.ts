import type { QueryClient } from '@tanstack/react-query'
import {
  createRequestComment,
  deleteRequestComment,
  listRequestComments,
  toggleRequestCommentLike,
  type RequestRead,
} from '@/api/requests'
import type { CommentSource } from '@/components/comments/CommentSection'

// The public comment section under a request (求助评论区). Optimistic changes also move the
// comment count on the request's detail page and on its cards in every cached list.
export function requestComments(requestId: string): CommentSource {
  const key = ['request-comments', requestId]
  return {
    key,
    list: (sort) => listRequestComments(requestId, sort),
    create: (body, mediaIds, replyToId) =>
      createRequestComment(requestId, body, mediaIds, replyToId),
    remove: deleteRequestComment,
    like: toggleRequestCommentLike,
    snapshot: (qc) => {
      const saved = [
        ...qc.getQueriesData({ queryKey: ['request', requestId] }),
        ...qc.getQueriesData({ queryKey: ['requests'] }),
        ...qc.getQueriesData({ queryKey: key }),
      ]
      return () => {
        for (const [k, data] of saved) qc.setQueryData(k, data)
      }
    },
    bumpCount: (qc: QueryClient, delta: number) => {
      const bump = (r: RequestRead) =>
        r.id === requestId ? { ...r, comment_count: (r.comment_count ?? 0) + delta } : r
      qc.setQueryData<RequestRead>(['request', requestId], (old) => (old ? bump(old) : old))
      qc.setQueriesData<RequestRead[]>({ queryKey: ['requests'] }, (list) =>
        Array.isArray(list) ? list.map(bump) : list,
      )
    },
  }
}
