import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ButtonDirective } from 'primeng/button';
import { SelectButton } from 'primeng/selectbutton';
import { SORT_OPTIONS, SortOrder, sortItems } from '../api';
import { Community } from '../community';
import { Accounts } from '../accounts';
import { PostSummary } from './post-summary';

/**
 * The student blog.
 *
 * Corrections, exam patterns and warnings about the material — the things that
 * do not fit in a file. Newest first, because the value of a correction decays.
 *
 * The write action appears only for someone who may actually write. Offering it
 * to everyone and refusing on submit would waste the reader's time; the empty
 * state below says how to get the permission instead.
 */
@Component({
  selector: 'app-feed',
  imports: [RouterLink, FormsModule, ButtonDirective, SelectButton, PostSummary],
  template: `
    <section class="head-band">
      <div class="wrap">
        <span class="label head-band__eyebrow">Student blog</span>
        <h1 class="head-band__title">What the files do not tell you</h1>
        <p class="head-band__standfirst">
          Corrections to notes, what the papers actually ask, and which revision of a manual your
          record is checked against.
        </p>
      </div>
    </section>

    <section class="wrap">
      @if (posts().length === 0) {
        <div class="state">
          <h2>Nothing posted yet</h2>
          <p>
            The blog is for what a file cannot hold — a mistake on page 11, a pattern across six
            papers. The first post can be yours.
          </p>
          @if (canPost()) {
            <p class="state__action">
              <a pButton severity="contrast" routerLink="/blog/new">Write a post</a>
            </p>
          }
        </div>
      } @else {
        <div class="feed__top">
          <span class="label"
            >{{ posts().length }} {{ posts().length === 1 ? 'post' : 'posts' }}</span
          >
          <div class="feed__tools">
            <!-- Labelled the way the finder labels its address rows, so the
                 control reads the same to a screen reader in both places. -->
            <h2 class="label" id="feed-sort">Sort</h2>
            <p-selectbutton
              [options]="sortOptions"
              optionLabel="label"
              optionValue="value"
              [allowEmpty]="false"
              [ngModel]="sort()"
              (ngModelChange)="sort.set($event)"
              ariaLabelledBy="feed-sort"
            />
            @if (canPost()) {
              <a pButton severity="contrast" routerLink="/blog/new">Write a post</a>
            } @else if (signedIn()) {
              <span class="form__hint">A moderator has not granted you posting yet.</span>
            }
          </div>
        </div>

        <ul class="ledger">
          @for (post of posts(); track post.id) {
            <li><app-post-summary [post]="post" /></li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    /* The count and the actions share a line, pushed apart. */
    .feed__top {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--s3);
      padding-block: var(--s5) var(--s3);
    }

    /* The sort and the write action travel together, so they wrap together
       rather than the sort being stranded beside the count. */
    .feed__tools {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--s3);
    }
  `,
})
export class Feed {
  private readonly community = inject(Community);
  private readonly accounts = inject(Accounts);

  /**
   * Newest first by default: the value of a correction decays, so the post
   * worth reading today is usually the last one written. Most upvoted is the
   * other question — "what did this blog decide was worth keeping" — and it is
   * one control away rather than a second page.
   */
  protected readonly sort = signal<SortOrder>('recent');
  protected readonly sortOptions = SORT_OPTIONS;

  protected readonly posts = computed(() => sortItems(this.community.posts(), this.sort()));
  protected readonly canPost = this.accounts.canPost;
  protected readonly signedIn = this.accounts.signedIn;
}
