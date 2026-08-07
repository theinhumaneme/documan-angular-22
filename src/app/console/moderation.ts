import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonDirective } from 'primeng/button';
import { Message } from 'primeng/message';
import { Comment, Post, formatDate, scoreOf } from '../api';
import { Accounts } from '../accounts';
import { Community } from '../community';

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
  imports: [RouterLink, ButtonDirective, Message],
  templateUrl: './moderation.html',
  styleUrl: './console.css',
})
export class Moderation {
  private readonly accounts = inject(Accounts);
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

  protected scoreOf(item: Post | Comment): number {
    return scoreOf(item);
  }

  protected authorName(authorId: number): string {
    return this.accounts.byId(authorId)?.username ?? 'account removed';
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
