import * as googleService from '../services/googleService';
import type { Comment, CamperProfile } from '../types';

export interface NewCommentContext {
  spreadsheetId: string;
  entityType: 'song' | 'prompt' | 'assignment' | 'playlist';
  entityId: string;
  currentUser: { name: string; email: string };
  entityOwnerEmail?: string;
  entityTitle?: string;
}

/** Fields that tie a song comment to a lyric and/or a moment in the song. */
export interface CommentAnchor {
  songTime?: number;
  versionId?: string;
  quote?: string;
  quoteContext?: string;
  session?: string;
}

/**
 * Save a new top-level comment and tell the song's owner and anyone @mentioned.
 * Shared by the Comments tab and the lyrics, so both behave the same.
 */
export const postComment = async (ctx: NewCommentContext, text: string, mentionedEmails: string[] = [], anchor: CommentAnchor = {}): Promise<Comment> => {
  const { spreadsheetId, entityType, entityId, currentUser, entityOwnerEmail, entityTitle } = ctx;
  const newComment = await googleService.createComment(spreadsheetId, {
    entityType,
    entityId,
    parentId: null,
    author: currentUser.name,
    authorEmail: currentUser.email,
    text,
    ...anchor,
  });

  if ((entityType === 'song' || entityType === 'playlist') && entityOwnerEmail && entityOwnerEmail !== currentUser.email) {
    const ownerLabel = entityType === 'playlist' ? (entityTitle || 'your playlist') : (entityTitle || 'your song');
    googleService.createNotification(spreadsheetId, {
      recipientEmail: entityOwnerEmail,
      type: 'comment_on_song',
      triggerUserEmail: currentUser.email,
      triggerUserName: currentUser.name,
      entityType,
      entityId,
      referenceId: newComment.id,
      message: `commented on "${ownerLabel}"`,
    }).catch(err => console.error('Failed to create comment notification', err));
  }

  if (mentionedEmails.length > 0) {
    const label = entityTitle ? `"${entityTitle}"` : (entityType === 'song' ? 'a song' : entityType === 'assignment' ? 'an assignment' : entityType === 'playlist' ? 'a playlist' : 'a prompt');
    const recipients = mentionedEmails.filter(e => e !== currentUser.email && e !== entityOwnerEmail);
    if (recipients.length > 0) {
      googleService.createNotifications(spreadsheetId, recipients.map(email => ({
        recipientEmail: email,
        type: 'mention_in_comment' as const,
        triggerUserEmail: currentUser.email,
        triggerUserName: currentUser.name,
        entityType,
        entityId,
        referenceId: newComment.id,
        message: `mentioned you in a comment on ${label}`,
      }))).catch(err => console.error('Failed to create mention notifications', err));
    }
  }

  return newComment;
};

export type { CamperProfile };
