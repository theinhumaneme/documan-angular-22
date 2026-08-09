import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonDirective } from 'primeng/button';
import { Message } from 'primeng/message';
import { Comment, Post, formatDate, scoreOf } from '../api';
import { Community } from '../community';
import { ConfirmDialog } from '../confirm-dialog';

/**
 * Moderation: everything written, with the actions a moderator has over it.
 *
 * Ordered by score ascending rather than by date, so the posts and comments
 * people have voted down surface first. A moderation queue sorted newest-first
 * is a reading list; sorted worst-first it is a queue.
 *
 * Comments are listed flat with a link to their thread rather than nested under
 * their posts. A moderator is looking for one bad comment, not reading
 * conversations, and nesting buries the thing being looked for.
 */
@Component({
  selector: 'app-moderation',
  imports: [RouterLink, ButtonDirective, Message, ConfirmDialog],
  templateUrl: './moderation.html',
  styleUrl: './console.css',
})
export class Moderation {
  private readonly community = inject(Community);

  protected readonly formatDate = formatDate;

  protected readonly posts = computed(() =>
    [...this.community.posts()].sort((a, b) => scoreOf(a) - scoreOf(b)),
  );

  protected readonly comments = computed(() =>
    [...this.community.comments()].sort((a, b) => scoreOf(a) - scoreOf(b)),
  );

  protected readonly error = signal<string | null>(null);
  /** Post ids are prefixed so they cannot collide with comment ids. */
  protected readonly confirming = signal<string | null>(null);

  /** The pending delete, described for the dialog, or null when nothing is. */
  protected readonly pendingDelete = computed(() => {
    const pending = this.confirming();
    if (pending === null) return null;
    if (pending.startsWith('post-')) {
      const post = this.posts().find((p) => `post-${p.id}` === pending);
      if (!post) return null;
      return {
        title: 'Delete this post?',
        detail: `“${post.title}” by ${this.authorName(post)} and every comment on it will be removed.`,
        label: 'Delete post',
      };
    }
    const comment = this.comments().find((c) => `comment-${c.id}` === pending);
    if (!comment) return null;
    return {
      title: 'Delete this comment?',
      detail: `The comment by ${this.authorName(comment)} on “${this.titleOf(comment)}” will be removed.`,
      label: 'Delete comment',
    };
  });

  /** Runs whichever delete the dialog is asking about. */
  protected confirmDelete(): void {
    const pending = this.confirming();
    if (pending === null) return;
    if (pending.startsWith('post-')) {
      const post = this.posts().find((p) => `post-${p.id}` === pending);
      if (post) void this.deletePost(post);
      return;
    }
    const comment = this.comments().find((c) => `comment-${c.id}` === pending);
    if (comment) void this.deleteComment(comment);
  }

  protected scoreOf(item: Post | Comment): number {
    return scoreOf(item);
  }

  /**
   * The server denormalises the author's username onto every post and comment,
   * so naming one costs nothing and cannot miss. Looking it up in the account
   * directory instead, as this did, quietly reported "account removed" for
   * anyone past the first page of it.
   */
  protected authorName(item: Post | Comment): string {
    return item.authorUsername;
  }

  protected titleOf(comment: Comment): string {
    return this.community.postById(comment.postId)?.title ?? 'deleted post';
  }

  protected async toggleComments(post: Post): Promise<void> {
    this.error.set(await this.community.setCommentsClosed(post.id, !post.commentsClosed));
  }

  protected async deletePost(post: Post): Promise<void> {
    this.error.set(await this.community.deletePost(post.id));
    this.confirming.set(null);
  }

  protected async deleteComment(comment: Comment): Promise<void> {
    this.error.set(await this.community.deleteComment(comment.id));
    this.confirming.set(null);
  }
}
