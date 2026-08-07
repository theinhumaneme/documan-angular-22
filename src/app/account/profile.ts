import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonDirective } from 'primeng/button';
import { Tag } from 'primeng/tag';
import { formatDate } from '../api';
import { Accounts } from '../accounts';
import { Community } from '../community';
import { PostSummary } from '../blog/post-summary';

/**
 * A public profile: who someone is and what they have written.
 *
 * The same page whether or not it is your own, because a profile is what
 * everyone else sees and there is no value in showing the holder a different
 * version of it. When it is yours, a link to the account settings appears —
 * that is the only difference.
 *
 * Role is shown; permissions are not. Whether someone has been granted posting
 * is between them and the moderators, and printing it on a public page invites
 * comparison for no benefit.
 */
@Component({
  selector: 'app-profile',
  imports: [RouterLink, ButtonDirective, Tag, PostSummary],
  template: `
    @if (account(); as who) {
      <section class="head-band">
        <div class="wrap">
          <span class="label head-band__eyebrow">Profile</span>
          <h1 class="head-band__title">{{ who.username }}</h1>
          <p class="head-band__standfirst">
            {{ who.firstName }} {{ who.lastName }}
            @if (who.department) {
              · {{ who.department.name }}
            }
            @if (who.year && who.semester) {
              · Year {{ who.year.value }}, semester {{ who.semester.name }}
            }
          </p>
          <p class="head-band__meta">
            <p-tag severity="secondary" [value]="who.role" />
            <span class="data">Joined {{ formatDate(who.dateCreated) }}</span>
            @if (isMe()) {
              <a class="head-band__link" routerLink="/account">Edit your account</a>
            }
          </p>
        </div>
      </section>

      <section class="wrap">
        <span class="label section-label">
          {{ posts().length }} {{ posts().length === 1 ? 'post' : 'posts' }} · {{ commentCount() }}
          {{ commentCount() === 1 ? 'comment' : 'comments' }}
        </span>

        @if (posts().length === 0) {
          <div class="state">
            <h2>{{ isMe() ? 'You have not posted yet' : 'No posts yet' }}</h2>
            <p>
              {{
                isMe()
                  ? 'Anything you write appears here, and on the student blog.'
                  : who.username + ' has not written a post yet.'
              }}
            </p>
            @if (isMe() && canPost()) {
              <p class="state__action">
                <a pButton severity="contrast" routerLink="/blog/new">Write a post</a>
              </p>
            }
          </div>
        } @else {
          <ul class="ledger">
            @for (post of posts(); track post.id) {
              <li><app-post-summary [post]="post" /></li>
            }
          </ul>
        }
      </section>
    } @else {
      <section class="wrap">
        <div class="state">
          <h2>No account called {{ username() }}</h2>
          <p>The username may have changed, or the account may have been removed.</p>
          <p class="state__action">
            <a pButton severity="contrast" routerLink="/blog">Back to the blog</a>
          </p>
        </div>
      </section>
    }
  `,
  styles: `
    .head-band__meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--s4);
      margin-top: var(--s4);
    }

    /* Metadata on ink: the muted slate used on paper would fall below a
       readable contrast here, so it lifts to the rule wash. */
    .head-band__meta .data {
      color: var(--wash);
    }

    .head-band__link {
      font-size: var(--t-small);
      color: var(--wash);
    }
  `,
})
export class Profile {
  private readonly accounts = inject(Accounts);
  private readonly community = inject(Community);

  readonly username = input.required<string>();

  protected readonly formatDate = formatDate;

  protected readonly account = computed(() => this.accounts.byUsername(this.username()));
  protected readonly isMe = computed(() => this.account()?.id === this.accounts.user()?.id);
  protected readonly canPost = this.accounts.canPost;

  protected readonly posts = computed(() => {
    const who = this.account();
    return who ? this.community.postsBy(who.id) : [];
  });

  protected readonly commentCount = computed(() => {
    const who = this.account();
    return who ? this.community.commentsBy(who.id).length : 0;
  });
}
