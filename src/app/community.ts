import { Injectable, computed, inject } from '@angular/core';
import { HttpClient, httpResource } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { API, Comment, EMPTY_PAGE, FileItem, MAX_PAGE_SIZE, Page, Post, Vote } from './api';
import { Accounts } from './accounts';

/**
 * The student blog — posts, comments and votes — and the reader's own starred
 * lists, which include starred files as well as posts. Files are here rather
 * than with the library because "what I have starred" is one question the
 * server answers from `/user/favourites/*`, and splitting it by what was
 * starred would mean two modules holding the same identity and refresh rules.
 *
 * Reads are `httpResource` so a screen re-renders when the data arrives; writes
 * are promises, because each is a command whose result the caller acts on. That
 * is the split `LibraryApi` already uses, and it is the same reasoning: a
 * resource is state a screen watches, a promise is something it does.
 *
 * Every write ends in `refresh()`. Nothing here is optimistic — the server owns
 * the vote tallies, and a count drawn before the server agreed with it is a
 * number that jumps when the reload lands.
 *
 * Identity is sent twice, and that is a state to get out of rather than a
 * design. Every request now carries the Clerk token, because the interceptor
 * attaches it; but these endpoints still read `?userId=` from the query string,
 * so what the server acts on is whatever `me()` puts there rather than who the
 * token says is asking. The two agree — `me()` reads the row `/user/me`
 * returned — but only because nothing is trying to make them disagree. The
 * parameter goes when the controllers take the authenticated user instead, and
 * `me()` goes with it.
 */

/** What the post editor collects. */
export interface PostDraft {
  title: string;
  description: string;
  content: string;
  /** Only an admin can set this; for everyone else the store ignores it. */
  announcement: boolean;
}

@Injectable({ providedIn: 'root' })
export class Community {
  private readonly accounts = inject(Accounts);
  private readonly http = inject(HttpClient);

  private me(): number | null {
    return this.accounts.user()?.id ?? null;
  }

  /* --- Reads ----------------------------------------------------------- */

  /**
   * The feed. One page of up to a hundred, newest first — the same ceiling the
   * subject page uses. Paging controls belong here the day a blog outgrows it.
   */
  private readonly postPage = httpResource<Page<Post>>(
    () => ({
      url: `${API}/post/all`,
      params: { size: MAX_PAGE_SIZE, sort: 'dateCreated,desc' },
    }),
    { defaultValue: EMPTY_PAGE },
  );

  /**
   * Every comment on the blog, not one thread's worth.
   *
   * `/comment/all` rather than a request per post: the feed shows a comment
   * count on every row, and the moderation console ranks all comments by score.
   * One page of a hundred serves both, where a request per post would be a
   * request per row.
   */
  private readonly commentPage = httpResource<Page<Comment>>(
    () => ({
      url: `${API}/comment/all`,
      params: { size: MAX_PAGE_SIZE, sort: 'dateCreated,desc' },
    }),
    { defaultValue: EMPTY_PAGE },
  );

  /**
   * What the reader has voted on and starred.
   *
   * `PostResponse` carries tallies, not the list of who voted, so "have I
   * upvoted this" cannot be read off a post. It comes from the reader's own
   * lists instead, which is three more requests but keeps a page of posts from
   * shipping every voter's id to every reader.
   *
   * Signed out, the request is skipped and every lookup answers "no".
   */
  private readonly myUpvotedPosts = this.votedPosts('UPVOTE');
  private readonly myDownvotedPosts = this.votedPosts('DOWNVOTE');
  private readonly myUpvotedComments = this.votedComments('UPVOTE');
  private readonly myDownvotedComments = this.votedComments('DOWNVOTE');

  private readonly myFavouritePostPage = httpResource<Page<Post>>(
    () => {
      const userId = this.me();
      if (userId === null) return undefined;
      return { url: `${API}/user/favourites/posts`, params: { userId, size: MAX_PAGE_SIZE } };
    },
    { defaultValue: EMPTY_PAGE },
  );

  /**
   * Files the reader has starred.
   *
   * Read as a list rather than as a flag on each file, because a `FileResponse`
   * carries a `favouriteCount` but not whether *you* are one of them — the same
   * asymmetry votes have, and answered the same way.
   */
  private readonly myFavouriteFilePage = httpResource<Page<FileItem>>(
    () => {
      const userId = this.me();
      if (userId === null) return undefined;
      return { url: `${API}/user/favourites/files`, params: { userId, size: MAX_PAGE_SIZE } };
    },
    { defaultValue: EMPTY_PAGE },
  );

  private votedPosts(voteType: 'UPVOTE' | 'DOWNVOTE') {
    return httpResource<Page<Post>>(
      () => {
        const userId = this.me();
        if (userId === null) return undefined;
        return {
          url: `${API}/user/votes/posts`,
          params: { userId, voteType, size: MAX_PAGE_SIZE },
        };
      },
      { defaultValue: EMPTY_PAGE },
    );
  }

  private votedComments(voteType: 'UPVOTE' | 'DOWNVOTE') {
    return httpResource<Page<Comment>>(
      () => {
        const userId = this.me();
        if (userId === null) return undefined;
        return {
          url: `${API}/user/votes/comments`,
          params: { userId, voteType, size: MAX_PAGE_SIZE },
        };
      },
      { defaultValue: EMPTY_PAGE },
    );
  }

  /** True while the feed has not arrived, so a screen can show its skeleton. */
  readonly loading = computed(() => this.postPage.isLoading() || this.commentPage.isLoading());

  /** Set when the feed could not be read at all. */
  readonly failed = computed(() => this.postPage.error() !== undefined);

  /** The feed: newest first. */
  readonly posts = computed(() =>
    [...this.postPage.value().content].sort((a, b) => b.dateCreated.localeCompare(a.dateCreated)),
  );

  readonly comments = computed(() => this.commentPage.value().content);

  postById(id: number): Post | undefined {
    return this.posts().find((p) => p.id === id);
  }

  commentById(id: number): Comment | undefined {
    return this.comments().find((c) => c.id === id);
  }

  /** One thread's comments. Ordering is the screen's to choose — see `sortItems`. */
  commentsOn(postId: number): Comment[] {
    return this.comments().filter((c) => c.postId === postId);
  }

  countComments(postId: number): number {
    return this.comments().filter((c) => c.postId === postId).length;
  }

  postsBy(authorId: number): Post[] {
    return this.posts().filter((p) => p.authorId === authorId);
  }

  commentsBy(authorId: number): Comment[] {
    return this.comments().filter((c) => c.authorId === authorId);
  }

  /** The posts raised onto the Announcements page, newest first. */
  readonly announcements = computed(() => this.posts().filter((p) => p.announcement));

  /** Posts the reader has starred, newest first. */
  readonly favourites = computed(() => this.myFavouritePostPage.value().content);

  /** Files the reader has starred, newest first. */
  readonly favouriteFiles = computed(() => this.myFavouriteFilePage.value().content);

  /* --- The reader's own state on an item -------------------------------- */

  /** Which way the reader has voted on a post, if at all. */
  myVoteOnPost(postId: number): Vote {
    if (this.myUpvotedPosts.value().content.some((p) => p.id === postId)) return 'up';
    if (this.myDownvotedPosts.value().content.some((p) => p.id === postId)) return 'down';
    return null;
  }

  myVoteOnComment(commentId: number): Vote {
    if (this.myUpvotedComments.value().content.some((c) => c.id === commentId)) return 'up';
    if (this.myDownvotedComments.value().content.some((c) => c.id === commentId)) return 'down';
    return null;
  }

  hasFavourited(postId: number): boolean {
    return this.favourites().some((p) => p.id === postId);
  }

  hasFavouritedFile(fileId: number): boolean {
    return this.favouriteFiles().some((f) => f.id === fileId);
  }

  /* --- Permission, which shapes the interface rather than securing it ---- */

  /**
   * An admin's call, not a moderator's: moderation is about what the blog may
   * carry, and this is about what the library says with its own voice.
   */
  mayAnnounce(): boolean {
    return this.accounts.isAdmin();
  }

  /**
   * Who may change this post: its author, or a moderator. Deleting someone
   * else's writing is a moderator action, editing your own is not.
   */
  mayEditPost(post: Post): boolean {
    const me = this.accounts.user();
    return me !== null && (post.authorId === me.id || this.accounts.isModerator());
  }

  mayDeletePost(post: Post): boolean {
    return this.mayEditPost(post);
  }

  mayEditComment(comment: Comment): boolean {
    const me = this.accounts.user();
    return me !== null && comment.authorId === me.id;
  }

  /** A comment can be removed by its writer, the post's author, or a moderator. */
  mayDeleteComment(comment: Comment): boolean {
    const me = this.accounts.user();
    if (!me) return false;
    if (comment.authorId === me.id || this.accounts.isModerator()) return true;
    return this.postById(comment.postId)?.authorId === me.id;
  }

  /** Whether the reader can add to this thread right now, and why not. */
  commentBlocked(post: Post): string | null {
    if (post.commentsClosed) return 'Comments are closed on this post.';
    if (!this.accounts.signedIn()) return 'Sign in to comment.';
    if (!this.accounts.canComment()) return 'A moderator has not granted you commenting yet.';
    return null;
  }

  /* --- Writes ----------------------------------------------------------- */

  async createPost(draft: PostDraft): Promise<string | null> {
    const userId = this.me();
    if (userId === null) return 'Sign in to write a post.';
    if (!this.accounts.canPost()) return 'A moderator has not granted you posting yet.';
    const invalid = validate(draft);
    if (invalid) return invalid;

    return this.run(() =>
      firstValueFrom(
        this.http.post<Post>(
          `${API}/post`,
          {
            title: draft.title.trim(),
            description: draft.description.trim(),
            content: draft.content.trim(),
            // Read through the gate rather than from the draft, so a form that
            // sends the flag without the standing to set it cannot raise a post.
            announcement: this.mayAnnounce() && draft.announcement,
          },
          { params: { userId } },
        ),
      ),
    );
  }

  async updatePost(id: number, draft: PostDraft): Promise<string | null> {
    const post = this.postById(id);
    if (!post) return 'That post no longer exists.';
    if (!this.mayEditPost(post)) return 'You cannot edit this post.';
    const invalid = validate(draft);
    if (invalid) return invalid;

    return this.run(() =>
      firstValueFrom(
        this.http.put<Post>(
          `${API}/post`,
          {
            title: draft.title.trim(),
            description: draft.description.trim(),
            content: draft.content.trim(),
            // The update takes every field, so both flags have to be restated.
            // An editor who cannot announce leaves the flag as it was, rather
            // than clearing a notice by saving a typo fix on someone else's post.
            commentsClosed: post.commentsClosed,
            announcement: this.mayAnnounce() ? draft.announcement : post.announcement,
          },
          { params: { postId: id } },
        ),
      ),
    );
  }

  async deletePost(id: number): Promise<string | null> {
    const post = this.postById(id);
    if (!post) return null;
    if (!this.mayDeletePost(post)) return 'You cannot delete this post.';
    // The server cascades the comments; nothing to remove separately.
    return this.run(() =>
      firstValueFrom(this.http.delete<void>(`${API}/post`, { params: { postId: id } })),
    );
  }

  /** Close or reopen a thread. The author's or a moderator's call. */
  async setCommentsClosed(id: number, closed: boolean): Promise<string | null> {
    const post = this.postById(id);
    if (!post) return 'That post no longer exists.';
    if (!this.mayEditPost(post)) return 'You cannot change this post.';

    return this.run(() =>
      firstValueFrom(
        this.http.put<Post>(
          `${API}/post`,
          {
            title: post.title,
            description: post.description,
            content: post.content,
            commentsClosed: closed,
            announcement: post.announcement,
          },
          { params: { postId: id } },
        ),
      ),
    );
  }

  async createComment(postId: number, content: string): Promise<string | null> {
    const post = this.postById(postId);
    if (!post) return 'That post no longer exists.';
    const blocked = this.commentBlocked(post);
    if (blocked) return blocked;
    if (!content.trim()) return 'Write something first.';

    const userId = this.me()!;
    return this.run(() =>
      firstValueFrom(
        this.http.post<Comment>(
          `${API}/comment`,
          { content: content.trim() },
          { params: { userId, postId } },
        ),
      ),
    );
  }

  async updateComment(id: number, content: string): Promise<string | null> {
    const comment = this.commentById(id);
    if (!comment) return 'That comment no longer exists.';
    if (!this.mayEditComment(comment)) return 'You can only edit your own comments.';
    if (!content.trim()) return 'A comment cannot be empty.';

    return this.run(() =>
      firstValueFrom(
        this.http.put<Comment>(
          `${API}/comment`,
          { content: content.trim() },
          { params: { commentId: id } },
        ),
      ),
    );
  }

  async deleteComment(id: number): Promise<string | null> {
    const comment = this.commentById(id);
    if (!comment) return null;
    if (!this.mayDeleteComment(comment)) return 'You cannot delete this comment.';
    return this.run(() =>
      firstValueFrom(this.http.delete<void>(`${API}/comment`, { params: { commentId: id } })),
    );
  }

  /**
   * Vote on a post or comment.
   *
   * Pressing the direction already chosen clears the vote, which is what every
   * arrow-pair in the wild does and saves needing a separate "unvote" control.
   * That is why the API has both a vote and a vote/remove endpoint.
   */
  async votePost(id: number, direction: 'up' | 'down'): Promise<void> {
    const userId = this.me();
    if (userId === null) return;
    const voteType = direction === 'up' ? 'UPVOTE' : 'DOWNVOTE';
    const path = this.myVoteOnPost(id) === direction ? '/post/vote/remove' : '/post/vote';
    await this.run(() =>
      firstValueFrom(
        this.http.post<Post>(`${API}${path}`, null, { params: { voteType, postId: id, userId } }),
      ),
    );
  }

  async voteComment(id: number, direction: 'up' | 'down'): Promise<void> {
    const userId = this.me();
    if (userId === null) return;
    const voteType = direction === 'up' ? 'UPVOTE' : 'DOWNVOTE';
    const path = this.myVoteOnComment(id) === direction ? '/comment/vote/remove' : '/comment/vote';
    await this.run(() =>
      firstValueFrom(
        this.http.post<Comment>(`${API}${path}`, null, {
          params: { voteType, commentId: id, userId },
        }),
      ),
    );
  }

  async toggleFavourite(id: number): Promise<void> {
    const userId = this.me();
    if (userId === null) return;
    const path = this.hasFavourited(id) ? '/post/favourite/remove' : '/post/favourite';
    await this.run(() =>
      firstValueFrom(
        this.http.post<Post>(`${API}${path}`, null, { params: { postId: id, userId } }),
      ),
    );
  }

  /** Star or unstar a file. The id is enough; the server holds the record. */
  async toggleFavouriteFile(fileId: number): Promise<void> {
    const userId = this.me();
    if (userId === null) return;
    const path = this.hasFavouritedFile(fileId)
      ? '/user/favourites/files/remove'
      : '/user/favourites/files';
    await this.run(() =>
      firstValueFrom(
        this.http.post<FileItem>(`${API}${path}`, null, { params: { fileId, userId } }),
      ),
    );
  }

  /**
   * Re-read everything a write could have changed.
   *
   * Deliberately broad. A vote moves a tally on the post, the reader's own vote
   * lists and the moderation ranking; working out the narrowest correct
   * invalidation for each write is how a cache goes subtly stale.
   */
  refresh(): void {
    this.postPage.reload();
    this.commentPage.reload();
    this.myUpvotedPosts.reload();
    this.myDownvotedPosts.reload();
    this.myUpvotedComments.reload();
    this.myDownvotedComments.reload();
    this.myFavouritePostPage.reload();
    this.myFavouriteFilePage.reload();
  }

  /**
   * Run a command, refresh, and turn a rejection into a sentence a screen can
   * show. The message is deliberately plain: the endpoints answer with a
   * problem detail the reader has no use for.
   */
  private async run(action: () => Promise<unknown>): Promise<string | null> {
    try {
      await action();
      this.refresh();
      return null;
    } catch {
      return 'That did not go through. Check your connection and try again.';
    }
  }
}

/** Field-level checks, in the order the editor reads. */
function validate(draft: PostDraft): string | null {
  if (!draft.title.trim()) return 'Give the post a title.';
  if (!draft.description.trim()) return 'Write a one-line summary for the feed.';
  if (!draft.content.trim()) return 'The post has no content yet.';
  return null;
}
