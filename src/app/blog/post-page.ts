import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Textarea } from 'primeng/textarea';
import { ButtonDirective } from 'primeng/button';
import { Message } from 'primeng/message';
import { Comment, formatDate, scoreOf, voteOf } from '../api';
import { Accounts } from '../accounts';
import { Community } from '../community';
import { VoteControl } from './vote-control';

/**
 * One post and its thread.
 *
 * Destructive actions confirm in place: pressing Delete turns that button into
 * a confirm-and-cancel pair rather than opening a dialog. Same protection, no
 * overlay to trap focus in and nothing to dismiss — and the row being deleted
 * stays visible while the reader decides, which a modal covers up.
 *
 * `confirming` and `editing` hold ids rather than booleans so that only one
 * comment can be in either state at a time. Two half-finished edits in one
 * thread is a way to lose work.
 */
@Component({
  selector: 'app-post-page',
  imports: [RouterLink, FormsModule, Textarea, ButtonDirective, Message, VoteControl],
  templateUrl: './post-page.html',
  styleUrl: './post-page.css',
})
export class PostPage {
  private readonly accounts = inject(Accounts);
  private readonly community = inject(Community);
  private readonly router = inject(Router);

  /** From the route. A string until it is parsed — `/blog/nonsense` is a miss. */
  readonly postId = input.required<string>();

  protected readonly formatDate = formatDate;

  private readonly id = computed(() => Number(this.postId()));
  protected readonly post = computed(() =>
    Number.isInteger(this.id()) ? this.community.postById(this.id()) : undefined,
  );

  protected readonly author = computed(() => {
    const post = this.post();
    return post ? this.accounts.byId(post.authorId) : undefined;
  });

  protected readonly comments = computed(() =>
    this.post() ? this.community.commentsOn(this.id()) : [],
  );

  protected readonly signedIn = this.accounts.signedIn;

  protected readonly score = computed(() => {
    const post = this.post();
    return post ? scoreOf(post) : 0;
  });

  protected readonly myVote = computed(() => {
    const post = this.post();
    const me = this.accounts.user();
    return post && me ? voteOf(post, me.id) : null;
  });

  protected readonly starred = computed(() => {
    const post = this.post();
    const me = this.accounts.user();
    return post && me ? post.favouritedBy.includes(me.id) : false;
  });

  protected readonly mayEdit = computed(() => {
    const post = this.post();
    return post ? this.community.mayEditPost(post) : false;
  });

  /** Null when the reader may comment; otherwise the reason they may not. */
  protected readonly commentBlocked = computed(() => {
    const post = this.post();
    return post ? this.community.commentBlocked(post) : 'That post no longer exists.';
  });

  protected readonly draft = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly confirming = signal<'post' | number | null>(null);
  protected readonly editing = signal<number | null>(null);
  protected readonly editDraft = signal('');

  /* --- The post ------------------------------------------------------- */

  protected vote(direction: 'up' | 'down'): void {
    this.community.votePost(this.id(), direction);
  }

  protected toggleStar(): void {
    this.community.toggleFavourite(this.id());
  }

  protected toggleComments(): void {
    const post = this.post();
    if (post) this.error.set(this.community.setCommentsClosed(post.id, !post.commentsClosed));
  }

  protected deletePost(): void {
    const failure = this.community.deletePost(this.id());
    if (failure) {
      this.error.set(failure);
      this.confirming.set(null);
      return;
    }
    // The post is gone, so staying here would render the "no such post" state.
    this.router.navigate(['/blog']);
  }

  /* --- The thread ----------------------------------------------------- */

  protected addComment(event: Event): void {
    event.preventDefault();
    const failure = this.community.createComment(this.id(), this.draft());
    this.error.set(failure);
    if (!failure) this.draft.set('');
  }

  protected startEdit(comment: Comment): void {
    this.editing.set(comment.id);
    this.editDraft.set(comment.content);
    this.confirming.set(null);
  }

  protected saveEdit(): void {
    const id = this.editing();
    if (id === null) return;
    const failure = this.community.updateComment(id, this.editDraft());
    this.error.set(failure);
    if (!failure) this.editing.set(null);
  }

  protected deleteComment(id: number): void {
    this.error.set(this.community.deleteComment(id));
    this.confirming.set(null);
  }

  protected voteComment(id: number, direction: 'up' | 'down'): void {
    this.community.voteComment(id, direction);
  }

  /* --- Per-comment questions the template asks ------------------------ */

  protected authorOf(comment: Comment) {
    return this.accounts.byId(comment.authorId);
  }

  /** Marks the post's own author in the thread, as the Flask app did. */
  protected isPostAuthor(comment: Comment): boolean {
    return comment.authorId === this.post()?.authorId;
  }

  protected scoreOfComment(comment: Comment): number {
    return scoreOf(comment);
  }

  protected myVoteOn(comment: Comment) {
    const me = this.accounts.user();
    return me ? voteOf(comment, me.id) : null;
  }

  protected mayEditComment(comment: Comment): boolean {
    return this.community.mayEditComment(comment);
  }

  protected mayDeleteComment(comment: Comment): boolean {
    return this.community.mayDeleteComment(comment);
  }
}
