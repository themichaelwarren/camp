
import React, { useState, useEffect } from 'react';
import { Comment as CommentType, CamperProfile } from '../types';
import * as googleService from '../services/googleService';
import Comment from './Comment';
import CommentForm from './CommentForm';
import { postComment, type CommentAnchor } from './commentPosting';
import { formatTime } from './usePlayback';

interface CommentsSectionProps {
  entityType: 'song' | 'prompt' | 'assignment' | 'playlist';
  entityId: string;
  spreadsheetId: string;
  currentUser: { name: string; email: string };
  campers?: CamperProfile[];
  entityOwnerEmail?: string;
  entityTitle?: string;
  /** Drop the card around it, for use inside another panel */
  bare?: boolean;
  /** Songs: the moment to pin a new comment to right now, or null when this song isn't the one playing */
  getTimeAnchor?: () => CommentAnchor | null;
  /** Songs: jump the player to a comment's moment */
  onSeekToComment?: (comment: CommentType) => void;
  /** Hand the loaded comments to the page, so it can mark them on the lyrics */
  onCommentsChange?: (comments: CommentType[]) => void;
}

const CommentsSection: React.FC<CommentsSectionProps> = ({
  bare = false,
  getTimeAnchor,
  onSeekToComment,
  onCommentsChange,
  entityType,
  entityId,
  spreadsheetId,
  currentUser,
  campers = [],
  entityOwnerEmail,
  entityTitle,
}) => {
  const [comments, setComments] = useState<CommentType[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // Where the song was when the box was ticked (not when it is posted)
  const [pinned, setPinned] = useState<CommentAnchor | null>(null);
  const canPin = !!getTimeAnchor?.();
  useEffect(() => { onCommentsChange?.(comments); }, [comments]);

  useEffect(() => {
    loadComments();
  }, [entityType, entityId]);

  // Polling effect: refresh comments every 10 seconds
  useEffect(() => {
    const POLL_INTERVAL = 10000; // 10 seconds
    let intervalId: NodeJS.Timeout | null = null;
    let isPageVisible = !document.hidden;

    const startPolling = () => {
      if (intervalId) return;
      intervalId = setInterval(() => {
        if (isPageVisible) {
          loadComments();
        }
      }, POLL_INTERVAL);
    };

    const stopPolling = () => {
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibilityChange = () => {
      isPageVisible = !document.hidden;
      if (isPageVisible) {
        loadComments();
        startPolling();
      } else {
        stopPolling();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    startPolling();

    return () => {
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [entityType, entityId, spreadsheetId]);

  const loadComments = async () => {
    try {
      const fetchedComments = await googleService.fetchComments(spreadsheetId, entityType, entityId);
      setComments(fetchedComments);
    } catch (error) {
      console.error('Failed to load comments', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateComment = async (text: string, mentionedEmails?: string[]) => {
    const anchor = pinned || {};
    const newComment = await postComment(
      { spreadsheetId, entityType, entityId, currentUser, entityOwnerEmail, entityTitle },
      text,
      mentionedEmails,
      anchor,
    );
    setComments(prev => [...prev, newComment]);
    setPinned(null);
  };

  const handleReply = async (parentId: string, text: string, mentionedEmails?: string[]) => {
    const newComment = await googleService.createComment(spreadsheetId, {
      entityType,
      entityId,
      parentId,
      author: currentUser.name,
      authorEmail: currentUser.email,
      text
    });
    setComments(prev => [...prev, newComment]);

    const parentComment = comments.find(c => c.id === parentId);
    if (parentComment && parentComment.authorEmail !== currentUser.email) {
      const label = entityTitle ? `"${entityTitle}"` : (entityType === 'song' ? 'a song' : entityType === 'assignment' ? 'an assignment' : entityType === 'playlist' ? 'a playlist' : 'a prompt');
      googleService.createNotification(spreadsheetId, {
        recipientEmail: parentComment.authorEmail,
        type: 'reply_to_comment',
        triggerUserEmail: currentUser.email,
        triggerUserName: currentUser.name,
        entityType,
        entityId,
        referenceId: newComment.id,
        message: `replied to your comment on ${label}`
      }).catch(err => console.error('Failed to create reply notification', err));
    }

    // Mention notifications for replies
    if (mentionedEmails && mentionedEmails.length > 0) {
      const label = entityTitle ? `"${entityTitle}"` : (entityType === 'song' ? 'a song' : entityType === 'assignment' ? 'an assignment' : entityType === 'playlist' ? 'a playlist' : 'a prompt');
      const alreadyNotified = new Set([currentUser.email]);
      if (parentComment) alreadyNotified.add(parentComment.authorEmail);
      const recipients = mentionedEmails.filter(e => !alreadyNotified.has(e));
      if (recipients.length > 0) {
        googleService.createNotifications(spreadsheetId, recipients.map(email => ({
          recipientEmail: email,
          type: 'mention_in_comment' as const,
          triggerUserEmail: currentUser.email,
          triggerUserName: currentUser.name,
          entityType,
          entityId,
          referenceId: newComment.id,
          message: `mentioned you in a reply on ${label}`
        }))).catch(err => console.error('Failed to create mention notifications', err));
      }
    }
  };

  const handleToggleReaction = async (commentId: string, emoji: string) => {
    const comment = comments.find(c => c.id === commentId);
    const wasAlreadyReacted = comment?.reactions[emoji]?.includes(currentUser.email);

    try {
      const updatedComment = await googleService.toggleReaction(
        spreadsheetId,
        commentId,
        emoji,
        currentUser.email
      );
      setComments(prev => prev.map((c) => (c.id === commentId ? updatedComment : c)));

      if (!wasAlreadyReacted && comment && comment.authorEmail !== currentUser.email) {
        const label = entityTitle ? `"${entityTitle}"` : (entityType === 'song' ? 'a song' : entityType === 'assignment' ? 'an assignment' : entityType === 'playlist' ? 'a playlist' : 'a prompt');
        googleService.createNotification(spreadsheetId, {
          recipientEmail: comment.authorEmail,
          type: 'reaction_on_comment',
          triggerUserEmail: currentUser.email,
          triggerUserName: currentUser.name,
          entityType,
          entityId,
          referenceId: comment.id,
          message: `reacted ${emoji} to your comment on ${label}`
        }).catch(err => console.error('Failed to create reaction notification', err));
      }
    } catch (error) {
      console.error('Failed to toggle reaction', error);
      alert('Failed to update reaction. Please try again.');
    }
  };

  const handleEditComment = async (commentId: string, newText: string) => {
    const comment = comments.find(c => c.id === commentId);
    if (!comment) return;
    const previousComments = comments;
    const updated = { ...comment, text: newText, editedAt: new Date().toISOString() };
    setComments(prev => prev.map(c => c.id === commentId ? updated : c));
    try {
      await googleService.updateCommentRow(spreadsheetId, updated);
    } catch (error) {
      console.error('Failed to edit comment', error);
      setComments(previousComments);
      alert('Failed to save edit. Please try again.');
    }
  };

  // Organize comments into a flat thread structure
  // Replies to replies are flattened under the top-level parent
  const topLevelComments = comments.filter((c) => !c.parentId);
  const getReplies = (parentId: string) => {
    const direct = comments.filter((c) => c.parentId === parentId);
    const all: typeof direct = [];
    const queue = [...direct];
    while (queue.length > 0) {
      const reply = queue.shift()!;
      all.push(reply);
      const nested = comments.filter((c) => c.parentId === reply.id);
      queue.push(...nested);
    }
    return all.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  };

  // Sort top-level comments by timestamp (newest first)
  const sortedComments = [...topLevelComments].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  if (isLoading) {
    return (
      <section className={bare ? 'min-w-0' : 'bg-white rounded-3xl border border-slate-200 shadow-sm p-8'}>
        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-6">Comments</h3>
        <div className="flex items-center justify-center py-8">
          <i className="fa-solid fa-spinner fa-spin text-slate-400 text-2xl"></i>
        </div>
      </section>
    );
  }

  return (
    <section className={bare ? 'min-w-0' : 'bg-white rounded-3xl border border-slate-200 shadow-sm p-8'}>
      <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-6">
        Comments {comments.length > 0 && `(${comments.length})`}
      </h3>

      <div className="space-y-6">
        {currentUser.email && (
          <div className="space-y-2">
            <CommentForm onSubmit={handleCreateComment} campers={campers} />
            {canPin && (
              <label className="flex items-center gap-2 text-xs text-slate-500 cursor-pointer select-none w-fit">
                <input type="checkbox" checked={!!pinned} onChange={e => setPinned(e.target.checked ? (getTimeAnchor?.() || null) : null)} className="rounded border-slate-300 text-indigo-600" />
                <i className="fa-solid fa-clock text-[10px] text-slate-400"></i>
                {pinned && pinned.songTime !== undefined ? `Pinned to ${formatTime(pinned.songTime)} in the song` : 'Pin to where the song is now'}
              </label>
            )}
          </div>
        )}

        {sortedComments.length > 0 ? (
          <div className="space-y-6 pt-6 border-t border-slate-100">
            {sortedComments.map((comment) => (
              <Comment
                key={comment.id}
                comment={comment}
                replies={getReplies(comment.id)}
                currentUserEmail={currentUser.email}
                onReply={handleReply}
                onToggleReaction={handleToggleReaction}
                onEditComment={handleEditComment}
                campers={campers}
                onSeekToComment={onSeekToComment}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-8 text-slate-400 text-sm">
            No comments yet. Be the first to comment!
          </div>
        )}
      </div>
    </section>
  );
};

export default CommentsSection;
