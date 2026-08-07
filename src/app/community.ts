import { Injectable, computed, inject } from '@angular/core';
import { Comment, Post } from './api';
import { Accounts } from './accounts';
import { persisted } from './local';

/**
 * The student blog: posts, comments, votes and favourites.
 *
 * Mirrors what `PostController` and `CommentController` expose in
 * documan-java21, so the day those endpoints are deployed this becomes a set
 * of HTTP calls and the screens above it do not change. The boundary is drawn
 * where the API draws it — accounts and roles live in `accounts.ts`, because
 * they are a different pair of controllers and a different concern.
 *
 * Identity is not a parameter. `write`, `vote` and `favourite` read the author
 * from the session, the way the real endpoints will read it from a token
 * instead of today's `?userId=` query parameter. That keeps every caller out of
 * the business of passing an id around, and means no screen can attribute an
 * action to someone else.
 *
 * Permission checks here shape the interface, they do not secure anything.
 * A store in the browser cannot enforce a rule against the person holding the
 * browser. They exist so that a reader is never shown a control that would
 * fail, and so the gates are in one place rather than repeated per template.
 */

/** What the post editor collects. */
export interface PostDraft {
  title: string;
  description: string;
  content: string;
  /** Only an admin can set this; for everyone else the store ignores it. */
  announcement: boolean;
}

const POSTS_KEY = 'documan.posts';
const COMMENTS_KEY = 'documan.comments';

/**
 * Seeded threads. Written as the kind of thing this audience actually posts —
 * a exam-shaped question, a correction to a set of notes, a warning about a
 * lab submission — so the feed can be judged as a feed rather than as lorem.
 */
const SEED_POSTS: Post[] = [
  {
    id: 1,
    title: 'Deadlock questions in Mid-2 come from the Coffman conditions, not the graphs',
    description:
      'Three years of Mid-2 papers ask you to name the four conditions and break one. The resource-allocation graphs barely appear.',
    content: `Every Mid-2 paper since 2022 has opened with the same shape of question: state the four Coffman conditions, then say which one your chosen prevention strategy breaks.

Mutual exclusion, hold and wait, no preemption, circular wait. Learn them as a list you can write from memory, because the marks are for naming them, not for explaining them.

The resource-allocation graph questions people spend the most time on are worth four marks and have appeared twice in six papers. Banker's algorithm has appeared once, as a numerical.

If you are short on time: the conditions, then safe-state versus unsafe-state, then the graphs last.`,
    authorId: 3,
    dateCreated: '2026-01-22T14:12:00Z',
    dateModified: '2026-01-22T14:12:00Z',
    commentsClosed: false,
    announcement: false,
    upvotedBy: [1, 2, 4, 5],
    downvotedBy: [],
    favouritedBy: [1, 4],
  },
  {
    id: 2,
    title: 'Unit 3 notes have the wrong SDT example on page 11',
    description:
      'The annotated parse tree for the expression grammar attributes the wrong production. Corrected version and what to write in the exam.',
    content: `Page 11 of the Unit 3 syntax-directed translation notes gives an annotated parse tree where the synthesised attribute is attached to E -> E + T, but the value is computed from the wrong child.

The tree in the notes reads E.val = E1.val + T.val with E1 pointing at the right-hand subtree. It should point at the left. Every worked example after it inherits the error, so if you learned it from that page your answers will be internally consistent and still wrong.

The version in Aho is correct. I have uploaded a corrected page under CSE / III / I / CT if you want the same layout without the mistake.

Worth checking before the exam rather than after.`,
    authorId: 2,
    dateCreated: '2026-02-03T09:40:00Z',
    dateModified: '2026-02-04T11:05:00Z',
    commentsClosed: false,
    announcement: false,
    upvotedBy: [1, 3],
    downvotedBy: [5],
    favouritedBy: [3],
  },
  {
    id: 3,
    title: 'Lab records are checked against the manual revision, so use R20',
    description:
      'Two batches lost marks last semester for submitting against an older manual. Check the revision on the cover before you write.',
    content: `The OS lab manual on Documan has both the R19 and R20 revisions filed under the same subject. The experiment order changed between them: what is experiment 6 in R19 is experiment 8 in R20.

Records are checked against R20. Two batches wrote against R19 last semester, got the right answers in the wrong order, and lost internal marks for it.

Open the manual and check the revision on the cover page before you start writing. If the cover says R19, you have the wrong file.`,
    authorId: 1,
    dateCreated: '2026-02-11T17:30:00Z',
    dateModified: '2026-02-11T17:30:00Z',
    commentsClosed: true,
    // Written by the admin and raised onto the Announcements page: a warning
    // about how work is marked, which is the case the flag exists for.
    announcement: true,
    upvotedBy: [2, 3, 4, 5],
    downvotedBy: [],
    favouritedBy: [2, 3, 5],
  },
];

const SEED_COMMENTS: Comment[] = [
  {
    id: 1,
    postId: 1,
    authorId: 2,
    content:
      'Adding to this: the 2024 paper asked for the conditions and then for a real example of each. Have one ready for hold and wait, it is the one people blank on.',
    dateCreated: '2026-01-22T18:02:00Z',
    dateModified: '2026-01-22T18:02:00Z',
    upvotedBy: [1, 3],
    downvotedBy: [],
  },
  {
    id: 2,
    postId: 1,
    authorId: 4,
    content: 'Checked against my 2023 paper and this holds. Thanks.',
    dateCreated: '2026-01-23T07:15:00Z',
    dateModified: '2026-01-23T07:15:00Z',
    upvotedBy: [3],
    downvotedBy: [],
  },
  {
    id: 3,
    postId: 2,
    authorId: 3,
    content:
      'This caught me in the sessional. I had memorised the version from the notes and could not work out why the marks came back short.',
    dateCreated: '2026-02-03T20:44:00Z',
    dateModified: '2026-02-03T20:44:00Z',
    upvotedBy: [1, 2],
    downvotedBy: [],
  },
];

@Injectable({ providedIn: 'root' })
export class Community {
  private readonly accounts = inject(Accounts);

  private readonly postStore = persisted<Post[]>(POSTS_KEY, SEED_POSTS);
  private readonly commentStore = persisted<Comment[]>(COMMENTS_KEY, SEED_COMMENTS);

  /** The feed: newest first. */
  readonly posts = computed(() =>
    [...this.postStore()].sort((a, b) => b.dateCreated.localeCompare(a.dateCreated)),
  );

  readonly comments = this.commentStore.asReadonly();

  postById(id: number): Post | undefined {
    return this.postStore().find((p) => p.id === id);
  }

  commentById(id: number): Comment | undefined {
    return this.commentStore().find((c) => c.id === id);
  }

  /** A thread, oldest first — a conversation reads forwards. */
  commentsOn(postId: number): Comment[] {
    return this.commentStore()
      .filter((c) => c.postId === postId)
      .sort((a, b) => a.dateCreated.localeCompare(b.dateCreated));
  }

  countComments(postId: number): number {
    return this.commentStore().filter((c) => c.postId === postId).length;
  }

  postsBy(authorId: number): Post[] {
    return this.posts().filter((p) => p.authorId === authorId);
  }

  commentsBy(authorId: number): Comment[] {
    return this.commentStore().filter((c) => c.authorId === authorId);
  }

  /**
   * The posts raised onto the Announcements page, newest first.
   *
   * `=== true` rather than a plain truth test: posts written before the flag
   * existed are already sitting in the reader's browser without the field.
   */
  readonly announcements = computed(() => this.posts().filter((p) => p.announcement === true));

  /**
   * Whether the reader may raise a post onto the Announcements page.
   *
   * An admin's call, not a moderator's: moderation is about what the blog may
   * carry, and this is about what the library says with its own voice.
   */
  mayAnnounce(): boolean {
    return this.accounts.isAdmin();
  }

  /** Posts the reader has starred, newest first. */
  readonly favourites = computed(() => {
    const me = this.accounts.user();
    return me ? this.posts().filter((p) => p.favouritedBy.includes(me.id)) : [];
  });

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

  createPost(draft: PostDraft): string | null {
    const me = this.accounts.user();
    if (!me) return 'Sign in to write a post.';
    if (!this.accounts.canPost()) return 'A moderator has not granted you posting yet.';
    const invalid = validate(draft);
    if (invalid) return invalid;

    const now = new Date().toISOString();
    this.postStore.update((list) => [
      ...list,
      {
        id: Math.max(0, ...list.map((p) => p.id)) + 1,
        title: draft.title.trim(),
        description: draft.description.trim(),
        content: draft.content.trim(),
        authorId: me.id,
        dateCreated: now,
        dateModified: now,
        commentsClosed: false,
        // Read through the gate rather than from the draft, so a form that
        // sends the flag without the standing to set it cannot raise a post.
        announcement: this.mayAnnounce() && draft.announcement,
        upvotedBy: [],
        downvotedBy: [],
        favouritedBy: [],
      },
    ]);
    return null;
  }

  updatePost(id: number, draft: PostDraft): string | null {
    const post = this.postById(id);
    if (!post) return 'That post no longer exists.';
    if (!this.mayEditPost(post)) return 'You cannot edit this post.';
    const invalid = validate(draft);
    if (invalid) return invalid;

    this.patchPost(id, {
      title: draft.title.trim(),
      description: draft.description.trim(),
      content: draft.content.trim(),
      dateModified: new Date().toISOString(),
      // An editor who cannot announce leaves the flag as it was, rather than
      // clearing a notice by saving a typo fix on someone else's post.
      announcement: this.mayAnnounce() ? draft.announcement : post.announcement === true,
    });
    return null;
  }

  deletePost(id: number): string | null {
    const post = this.postById(id);
    if (!post) return null;
    if (!this.mayDeletePost(post)) return 'You cannot delete this post.';
    this.postStore.update((list) => list.filter((p) => p.id !== id));
    // A comment on a deleted post has nothing to attach to.
    this.commentStore.update((list) => list.filter((c) => c.postId !== id));
    return null;
  }

  /** Close or reopen a thread. The author's or a moderator's call. */
  setCommentsClosed(id: number, closed: boolean): string | null {
    const post = this.postById(id);
    if (!post) return 'That post no longer exists.';
    if (!this.mayEditPost(post)) return 'You cannot change this post.';
    this.patchPost(id, { commentsClosed: closed });
    return null;
  }

  createComment(postId: number, content: string): string | null {
    const post = this.postById(postId);
    if (!post) return 'That post no longer exists.';
    const blocked = this.commentBlocked(post);
    if (blocked) return blocked;
    if (!content.trim()) return 'Write something first.';

    const me = this.accounts.user()!;
    const now = new Date().toISOString();
    this.commentStore.update((list) => [
      ...list,
      {
        id: Math.max(0, ...list.map((c) => c.id)) + 1,
        postId,
        authorId: me.id,
        content: content.trim(),
        dateCreated: now,
        dateModified: now,
        upvotedBy: [],
        downvotedBy: [],
      },
    ]);
    return null;
  }

  updateComment(id: number, content: string): string | null {
    const comment = this.commentById(id);
    if (!comment) return 'That comment no longer exists.';
    if (!this.mayEditComment(comment)) return 'You can only edit your own comments.';
    if (!content.trim()) return 'A comment cannot be empty.';
    this.commentStore.update((list) =>
      list.map((c) =>
        c.id === id ? { ...c, content: content.trim(), dateModified: new Date().toISOString() } : c,
      ),
    );
    return null;
  }

  deleteComment(id: number): string | null {
    const comment = this.commentById(id);
    if (!comment) return null;
    if (!this.mayDeleteComment(comment)) return 'You cannot delete this comment.';
    this.commentStore.update((list) => list.filter((c) => c.id !== id));
    return null;
  }

  /**
   * Vote on a post or comment.
   *
   * Pressing the direction already chosen clears the vote, which is what every
   * arrow-pair in the wild does and saves needing a separate "unvote" control.
   * The two remove endpoints on the API cover it.
   */
  votePost(id: number, direction: 'up' | 'down'): void {
    const me = this.accounts.user();
    if (!me) return;
    this.postStore.update((list) =>
      list.map((p) => (p.id === id ? applyVote(p, me.id, direction) : p)),
    );
  }

  voteComment(id: number, direction: 'up' | 'down'): void {
    const me = this.accounts.user();
    if (!me) return;
    this.commentStore.update((list) =>
      list.map((c) => (c.id === id ? applyVote(c, me.id, direction) : c)),
    );
  }

  toggleFavourite(id: number): void {
    const me = this.accounts.user();
    if (!me) return;
    this.postStore.update((list) =>
      list.map((p) =>
        p.id === id
          ? {
              ...p,
              favouritedBy: p.favouritedBy.includes(me.id)
                ? p.favouritedBy.filter((u) => u !== me.id)
                : [...p.favouritedBy, me.id],
            }
          : p,
      ),
    );
  }

  private patchPost(id: number, changes: Partial<Post>): void {
    this.postStore.update((list) => list.map((p) => (p.id === id ? { ...p, ...changes } : p)));
  }
}

/**
 * Move an account's vote to `direction`, or clear it if that is where it
 * already was. Written generically over the two vote arrays so a post and a
 * comment do not need separate copies of the same three-way rule.
 */
function applyVote<T extends { upvotedBy: number[]; downvotedBy: number[] }>(
  item: T,
  userId: number,
  direction: 'up' | 'down',
): T {
  const wasUp = item.upvotedBy.includes(userId);
  const wasDown = item.downvotedBy.includes(userId);
  const repeat = direction === 'up' ? wasUp : wasDown;
  return {
    ...item,
    upvotedBy: item.upvotedBy
      .filter((u) => u !== userId)
      .concat(direction === 'up' && !repeat ? [userId] : []),
    downvotedBy: item.downvotedBy
      .filter((u) => u !== userId)
      .concat(direction === 'down' && !repeat ? [userId] : []),
  };
}

/** Field-level checks, in the order the editor reads. */
function validate(draft: PostDraft): string | null {
  if (!draft.title.trim()) return 'Give the post a title.';
  if (!draft.description.trim()) return 'Write a one-line summary for the feed.';
  if (!draft.content.trim()) return 'The post has no content yet.';
  return null;
}
