import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Post, formatDate, scoreOf } from '../api';
import { Accounts } from '../accounts';
import { Community } from '../community';

/**
 * One post as it appears in a list.
 *
 * Shared by the feed, a profile and the favourites page. Extracted because
 * those three would otherwise hold three copies of the same row, and the first
 * change to a byline would have to be made three times — or, more likely, once.
 *
 * The score is shown but not adjustable here. A list is for deciding what to
 * read; voting belongs on the thing you have read, and a row of arrows in every
 * row would compete with the titles for the reader's attention.
 */
@Component({
  selector: 'app-post-summary',
  imports: [RouterLink],
  template: `
    <article class="summary">
      <!-- Score first: in a ledger the number is the column you scan down. -->
      <div class="summary__score" [class.summary__score--none]="score() === 0">
        <span class="summary__number">{{ score() > 0 ? '+' : '' }}{{ score() }}</span>
        <span class="label summary__unit">{{
          score() === 1 || score() === -1 ? 'vote' : 'votes'
        }}</span>
      </div>

      <div class="summary__body">
        <h3 class="summary__title">
          <a [routerLink]="['/blog', post().id]">{{ post().title }}</a>
        </h3>
        <p class="summary__standfirst">{{ post().description }}</p>
        <p class="data summary__byline">
          @if (author(); as who) {
            <a [routerLink]="['/u', who.username]">{{ who.username }}</a>
          } @else {
            <span>account removed</span>
          }
          · {{ formatDate(post().dateCreated) }} · {{ commentCount() }}
          {{ commentCount() === 1 ? 'comment' : 'comments' }}
          @if (post().commentsClosed) {
            · closed
          }
        </p>
      </div>
    </article>
  `,
  styleUrl: './post-summary.css',
})
export class PostSummary {
  private readonly accounts = inject(Accounts);
  private readonly community = inject(Community);

  readonly post = input.required<Post>();

  protected readonly formatDate = formatDate;
  protected readonly score = computed(() => scoreOf(this.post()));
  protected readonly author = computed(() => this.accounts.byId(this.post().authorId));
  protected readonly commentCount = computed(() => this.community.countComments(this.post().id));
}
