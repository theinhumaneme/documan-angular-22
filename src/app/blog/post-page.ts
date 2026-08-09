import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Textarea } from 'primeng/textarea';
import { SelectButton } from 'primeng/selectbutton';
import { ButtonDirective } from 'primeng/button';
import { Message } from 'primeng/message';
import { Comment, SORT_OPTIONS, SortOrder, formatDate, scoreOf, sortItems } from '../api';
import { Accounts } from '../accounts';
import { Community } from '../community';
import { ConfirmDialog } from '../confirm-dialog';
import { VoteControl } from './vote-control';

/**
 * One post and its thread.
 *
 * Deleting a post or a comment goes through `ConfirmDialog`, the same way the
 * library's deletes do. Both destroy something a reader cannot get back, and a
 * question that interrupts is the right weight for that — where an inline
 * confirm is small enough to answer by reflex, in the row you were already
 * clicking in.
 *
 * `confirming` and `editing` hold ids rather than booleans so that only one
 * comment can be in either state at a time. Two half-finished edits in one
 * thread is a way to lose work.
 */
@Component({
  selector: 'app-post-page',
  imports: [
    RouterLink,
    FormsModule,
    Textarea,
    SelectButton,
    ButtonDirective,
    Message,
    VoteControl,
    ConfirmDialog,
  ],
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

  /* The author's name is denormalised onto the post and every comment, which is
   * the only source that works for an ordinary reader. This used to look the id
   * up in `accounts.byId`, and that reads the admin console's directory — loaded
   * only for moderators. So every byline on this page rendered "account removed"
   * for everybody else, on posts whose authors were present the whole time. */

  /**
   * Newest first by default, matching the feed.
   *
   * The thread used to read forwards, oldest first, which is the right shape
   * for a conversation. It is the wrong shape for a correction thread that a
   * reader returns to: the reply that matters is the one added since they last
   * looked, and it was at the bottom. Most upvoted answers the other question.
   */
  protected readonly commentSort = signal<SortOrder>('recent');
  protected readonly sortOptions = SORT_OPTIONS;

  protected readonly comments = computed(() =>
    this.post() ? sortItems(this.community.commentsOn(this.id()), this.commentSort()) : [],
  );

  protected readonly signedIn = this.accounts.signedIn;

  protected readonly score = computed(() => {
    const post = this.post();
    return post ? scoreOf(post) : 0;
  });

  protected readonly myVote = computed(() =>
    this.post() ? this.community.myVoteOnPost(this.id()) : null,
  );

  protected readonly starred = computed(() =>
    this.post() ? this.community.hasFavourited(this.id()) : false,
  );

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

  /**
   * The pending delete, described for the dialog, or null when nothing is
   * pending. One computed rather than two dialogs: the question differs only in
   * what it names, and naming the thing that is about to go is the whole job.
   */
  protected readonly pendingDelete = computed(() => {
    const pending = this.confirming();
    if (pending === null) return null;
    if (pending === 'post') {
      return {
        title: 'Delete this post?',
        detail: `“${this.post()?.title ?? 'This post'}” and every comment on it will be removed.`,
        label: 'Delete post',
      };
    }
    const comment = this.comments().find((c) => c.id === pending);
    if (!comment) return null;
    return {
      title: 'Delete this comment?',
      detail: `The comment by ${comment.authorUsername} will be removed from this thread.`,
      label: 'Delete comment',
    };
  });

  /** Runs whichever delete the dialog is asking about. */
  protected confirmDelete(): void {
    const pending = this.confirming();
    if (pending === 'post') {
      void this.deletePost();
    } else if (pending !== null) {
      void this.deleteComment(pending);
    }
  }

  /* --- The post ------------------------------------------------------- */

  protected vote(direction: 'up' | 'down'): void {
    this.community.votePost(this.id(), direction);
  }

  protected toggleStar(): void {
    this.community.toggleFavourite(this.id());
  }

  protected async toggleComments(): Promise<void> {
    const post = this.post();
    if (post) this.error.set(await this.community.setCommentsClosed(post.id, !post.commentsClosed));
  }

  protected async deletePost(): Promise<void> {
    const failure = await this.community.deletePost(this.id());
    if (failure) {
      this.error.set(failure);
      this.confirming.set(null);
      return;
    }
    // The post is gone, so staying here would render the "no such post" state.
    this.router.navigate(['/blog']);
  }

  /* --- The thread ----------------------------------------------------- */

  protected async addComment(event: Event): Promise<void> {
    event.preventDefault();
    const failure = await this.community.createComment(this.id(), this.draft());
    this.error.set(failure);
    if (!failure) this.draft.set('');
  }

  protected startEdit(comment: Comment): void {
    this.editing.set(comment.id);
    this.editDraft.set(comment.content);
    this.confirming.set(null);
  }

  protected async saveEdit(): Promise<void> {
    const id = this.editing();
    if (id === null) return;
    const failure = await this.community.updateComment(id, this.editDraft());
    this.error.set(failure);
    if (!failure) this.editing.set(null);
  }

  protected async deleteComment(id: number): Promise<void> {
    this.error.set(await this.community.deleteComment(id));
    this.confirming.set(null);
  }

  protected voteComment(id: number, direction: 'up' | 'down'): void {
    this.community.voteComment(id, direction);
  }

  /* --- Per-comment questions the template asks ------------------------ */

  /** Marks the post's own author in the thread, as the Flask app did. */
  protected isPostAuthor(comment: Comment): boolean {
    return comment.authorId === this.post()?.authorId;
  }

  protected scoreOfComment(comment: Comment): number {
    return scoreOf(comment);
  }

  protected myVoteOn(comment: Comment) {
    return this.community.myVoteOnComment(comment.id);
  }

  protected mayEditComment(comment: Comment): boolean {
    return this.community.mayEditComment(comment);
  }

  protected mayDeleteComment(comment: Comment): boolean {
    return this.community.mayDeleteComment(comment);
  }
}
