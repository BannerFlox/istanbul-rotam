"use client";

import { useMemo, useState } from "react";
import { ArrowBigUp, MessageSquareReply, Send, Star } from "lucide-react";
import { AuthUserProfile, PostComment, PostType } from "@/types";

interface CommentNode extends PostComment {
  replies: CommentNode[];
}

function buildCommentTree(flat: PostComment[]): CommentNode[] {
  const byId = new Map<string, CommentNode>();
  const roots: CommentNode[] = [];

  for (const c of flat) {
    byId.set(c.id, { ...c, replies: [] });
  }

  for (const node of byId.values()) {
    if (node.parentId && byId.has(node.parentId)) {
      byId.get(node.parentId)!.replies.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

interface CommentItemProps {
  node: CommentNode;
  depth: number;
  postId: string;
  currentUser: AuthUserProfile | null;
  upvotedCommentIds: Set<string>;
  onReply: (
    postId: string,
    content: string,
    parentId: string
  ) => Promise<boolean>;
  onUpvote: (postId: string, commentId: string) => void;
  onMessageUser?: (userId: string | undefined, username: string) => void;
}

function CommentItem({
  node,
  depth,
  postId,
  currentUser,
  upvotedCommentIds,
  onReply,
  onUpvote,
  onMessageUser,
}: CommentItemProps) {
  const [isReplying, setIsReplying] = useState(false);
  const [showUserAction, setShowUserAction] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [isSending, setIsSending] = useState(false);

  const isUpvoted = upvotedCommentIds.has(node.id);

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed) return;
    setIsSending(true);
    try {
      const ok = await onReply(postId, trimmed, node.id);
      if (ok) {
        setReplyText("");
        setIsReplying(false);
      }
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div
      className={
        depth > 0
          ? "mt-2 border-l-2 border-slate-200 pl-3 dark:border-slate-700/80"
          : ""
      }
    >
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800/80 dark:bg-slate-950/70">
        <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
          <div className="relative flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowUserAction((prev) => !prev)}
              className="font-semibold text-teal-700 hover:underline dark:text-teal-300"
            >
              @{node.username}
            </button>
            {showUserAction && onMessageUser && node.userId !== currentUser?.id && (
              <button
                type="button"
                onClick={() => {
                  setShowUserAction(false);
                  onMessageUser(node.userId, node.username);
                }}
                className="rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950"
              >
                Mesaj Gönder
              </button>
            )}
            {node.routeRating !== null && node.routeRating > 0 && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                {node.routeRating}/5
              </span>
            )}
          </div>
          <span className="text-slate-400 dark:text-slate-500">
            {node.createdAt}
          </span>
        </div>

        <p className="leading-relaxed text-slate-700 dark:text-slate-200">
          {node.content}
        </p>

        {/* Upvote + Yanıtla aksiyonları */}
        <div className="mt-1.5 flex items-center gap-3 text-[11px]">
          <button
            type="button"
            onClick={() => onUpvote(postId, node.id)}
            className={`inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 font-semibold transition-colors ${
              isUpvoted
                ? "bg-teal-500/15 text-teal-700 dark:text-teal-300"
                : "text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            }`}
          >
            <ArrowBigUp
              className={`h-3.5 w-3.5 ${isUpvoted ? "fill-current" : ""}`}
            />
            <span>{node.upvotes}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsReplying((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 font-medium text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <MessageSquareReply className="h-3 w-3" />
            <span>Yanıtla</span>
          </button>
        </div>

        {isReplying && (
          <form onSubmit={handleReplySubmit} className="mt-2 flex gap-1.5">
            <input
              type="text"
              disabled={isSending}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={
                currentUser
                  ? `@${node.username} kişisine yanıt yazın...`
                  : "Yanıt için giriş yapın..."
              }
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={isSending || !replyText.trim()}
              className="inline-flex items-center justify-center rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-500 disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950"
            >
              <Send className="h-3 w-3" />
            </button>
          </form>
        )}
      </div>

      {/* İç içe alt yanıtlar (max görsel girinti derinliği 4) */}
      {node.replies.length > 0 && (
        <div className={depth < 4 ? "space-y-2" : "space-y-2"}>
          {node.replies.map((child) => (
            <CommentItem
              key={child.id}
              node={child}
              depth={Math.min(depth + 1, 4)}
              postId={postId}
              currentUser={currentUser}
              upvotedCommentIds={upvotedCommentIds}
              onReply={onReply}
              onUpvote={onUpvote}
              onMessageUser={onMessageUser}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface CommentThreadProps {
  postId: string;
  postType: PostType;
  comments: PostComment[];
  currentUser: AuthUserProfile | null;
  upvotedCommentIds: Set<string>;
  onAddComment: (
    postId: string,
    content: string,
    parentId?: string | null,
    routeRating?: number | null
  ) => Promise<boolean>;
  onUpvoteComment: (postId: string, commentId: string) => void;
  onMessageUser?: (userId: string | undefined, username: string) => void;
}

export function CommentThread({
  postId,
  postType,
  comments,
  currentUser,
  upvotedCommentIds,
  onAddComment,
  onUpvoteComment,
  onMessageUser,
}: CommentThreadProps) {
  const [commentText, setCommentText] = useState("");
  const [routeRating, setRouteRating] = useState<number>(0);
  const [isSending, setIsSending] = useState(false);

  const tree = useMemo(() => buildCommentTree(comments), [comments]);

  const handleRootSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const trimmed = commentText.trim();
    if (!trimmed) return;
    setIsSending(true);
    try {
      const ok = await onAddComment(
        postId,
        trimmed,
        null,
        postType === "route" && routeRating > 0 ? routeRating : null
      );
      if (ok) {
        setCommentText("");
        setRouteRating(0);
      }
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="mt-2 space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-800/80"
    >
      {/* Kök yorum / rota değerlendirme formu */}
      <form onSubmit={handleRootSubmit} className="space-y-2">
        {postType === "route" && (
          <div className="flex items-center justify-between rounded-xl border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px]">
            <span className="font-medium text-amber-800 dark:text-amber-200">
              Rotayı Puanla:
            </span>
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() =>
                    setRouteRating((prev) => (prev === star ? 0 : star))
                  }
                  aria-label={`${star} yıldız ver`}
                  className="p-0.5"
                >
                  <Star
                    className={`h-4 w-4 ${
                      star <= routeRating
                        ? "fill-amber-400 text-amber-400"
                        : "text-slate-400 dark:text-slate-600"
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex gap-1.5">
          <input
            type="text"
            disabled={isSending}
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder={
              currentUser
                ? postType === "route"
                  ? "Rota hakkında yorum yazın..."
                  : "Yorumunuzu yazın..."
                : "Yorum için giriş yapın..."
            }
            className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-500/70"
          />
          <button
            type="submit"
            disabled={isSending || !commentText.trim()}
            aria-label="Yorumu gönder"
            className="inline-flex items-center justify-center rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>

      {/* İç içe yorum ağacı */}
      {tree.length === 0 ? (
        <p className="text-xs text-slate-500">
          Henüz yorum yok. İlk yanıtı sen yaz!
        </p>
      ) : (
        <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
          {tree.map((node) => (
            <CommentItem
              key={node.id}
              node={node}
              depth={0}
              postId={postId}
              currentUser={currentUser}
              upvotedCommentIds={upvotedCommentIds}
              onReply={(pId, txt, parentId) =>
                onAddComment(pId, txt, parentId, null)
              }
              onUpvote={onUpvoteComment}
              onMessageUser={onMessageUser}
            />
          ))}
        </div>
      )}
    </div>
  );
}
