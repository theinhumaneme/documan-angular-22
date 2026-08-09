import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { Checkbox } from 'primeng/checkbox';
import { ButtonDirective } from 'primeng/button';
import { Message } from 'primeng/message';
import { Accounts } from '../accounts';
import { Community } from '../community';

/**
 * Write or edit a post.
 *
 * One component for both, because they are the same three fields and the same
 * validation — a separate editor for edits would be two copies of a form that
 * has to stay identical. Which mode it is in is decided by whether the route
 * carried a post id.
 *
 * The fields are seeded from the post through an `effect` rather than at
 * construction, because on the edit route the component may be created before
 * the store has the post — and the effect is guarded so that it fills the form
 * once and then leaves the reader's typing alone.
 */
@Component({
  selector: 'app-post-editor',
  imports: [RouterLink, FormsModule, InputText, Textarea, Checkbox, ButtonDirective, Message],
  templateUrl: './post-editor.html',
})
export class PostEditor {
  private readonly accounts = inject(Accounts);
  private readonly community = inject(Community);
  private readonly router = inject(Router);

  /** Absent on `/blog/new`. Present on `/blog/:postId/edit`. */
  readonly postId = input<string>();

  protected readonly editing = computed(() => this.postId() !== undefined);
  protected readonly post = computed(() => {
    const id = Number(this.postId());
    return Number.isInteger(id) ? this.community.postById(id) : undefined;
  });

  protected readonly title = signal('');
  protected readonly description = signal('');
  protected readonly content = signal('');
  protected readonly announcement = signal(false);
  protected readonly error = signal<string | null>(null);

  /** Only an admin is offered the announcement flag. */
  protected readonly mayAnnounce = computed(() => this.community.mayAnnounce());

  /** True once the form has been seeded, so it is never seeded twice. */
  private seeded = false;

  /**
   * Why the reader cannot use this form, if they cannot. The route guard has
   * already turned away anyone not signed in and anyone without posting rights
   * on the new route; this catches the edit route, where the guard only knows
   * the reader is signed in and not whether the post is theirs.
   */
  protected readonly blocked = computed(() => {
    if (!this.editing()) return null;
    const post = this.post();
    if (!post) return 'That post no longer exists.';
    if (!this.community.mayEditPost(post)) return 'You can only edit your own posts.';
    return null;
  });

  constructor() {
    effect(() => {
      const post = this.post();
      if (this.seeded || !post) return;
      this.seeded = true;
      this.title.set(post.title);
      this.description.set(post.description);
      this.content.set(post.content);
      this.announcement.set(post.announcement === true);
    });
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    const draft = {
      title: this.title(),
      description: this.description(),
      content: this.content(),
      announcement: this.announcement(),
    };
    const post = this.post();
    const failure = post
      ? await this.community.updatePost(post.id, draft)
      : await this.community.createPost(draft);
    this.error.set(failure);
    if (failure) return;

    // Land on the post itself: the first thing anyone wants after writing is to
    // read it as everyone else will.
    if (post) {
      this.router.navigate(['/blog', post.id]);
    } else {
      const written = this.community.posts()[0];
      this.router.navigate(written ? ['/blog', written.id] : ['/blog']);
    }
  }

  protected readonly cancelLink = computed(() => {
    const post = this.post();
    return post ? ['/blog', post.id] : ['/blog'];
  });
}
