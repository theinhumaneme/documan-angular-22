import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatDate } from '../api';
import { Community } from '../community';

/**
 * Service notices.
 *
 * Two sources, and the difference is worth keeping visible. The notices at the
 * foot are editorial — written into this file, because the deployed API has no
 * post endpoint and inventing a fourth kind of record for content that changes
 * a few times a year would add a table to maintain. Above them are posts an
 * admin has flagged as announcements, which is how a notice gets written
 * without a deploy.
 *
 * A flagged post stays a post: it keeps its thread and its votes, and it is
 * still on the blog. This page raises it, it does not move it.
 */
@Component({
  selector: 'app-announcements',
  imports: [RouterLink],
  template: `
    <section class="head-band">
      <div class="wrap">
        <span class="label head-band__eyebrow">Announcements</span>
        <h1 class="head-band__title">What changed, and what is coming</h1>
        <p class="head-band__standfirst">
          Notices about the library itself. Course material and corrections go in the
          <a routerLink="/blog">student blog</a>.
        </p>
      </div>
    </section>

    <section class="wrap">
      @if (announcements().length) {
        <h2 class="label section-label">From the blog</h2>
        <ul class="ledger notices">
          @for (post of announcements(); track post.id) {
            <li>
              <time class="data" [attr.datetime]="post.dateCreated">
                {{ formatDate(post.dateCreated) }}
              </time>
              <h3 class="notices__title">
                <a class="notices__link" [routerLink]="['/blog', post.id]">{{ post.title }}</a>
              </h3>
              <p class="notices__body">{{ post.description }}</p>
            </li>
          }
        </ul>
      }

      <h2 class="label section-label">Notices</h2>
      <ul class="ledger notices">
        @for (notice of notices; track notice.date) {
          <li>
            <time class="data" [attr.datetime]="notice.date">{{ formatDate(notice.date) }}</time>
            <h3 class="notices__title">{{ notice.title }}</h3>
            <p class="notices__body">{{ notice.body }}</p>
          </li>
        }
      </ul>
    </section>
  `,
  styles: `
    /* The second heading needs air above it, or it reads as a caption on the
       last announcement rather than as the start of its own list. */
    .notices + .label {
      display: block;
      margin-top: var(--s6);
    }

    .notices__title {
      font-size: 1.25rem;
      margin-block: var(--s2);
    }

    /* A raised post is a link to the thread; the editorial notices are not
       links, so only this one is drawn as one. */
    .notices__link {
      text-decoration: none;
    }

    .notices__link:hover {
      text-decoration: underline;
    }

    .notices__body {
      max-width: 38rem;
      color: var(--slate);
    }
  `,
})
export class Announcements {
  private readonly community = inject(Community);

  protected readonly announcements = this.community.announcements;
  protected readonly formatDate = formatDate;

  protected readonly notices = [
    {
      date: '2026-02-14T00:00:00Z',
      title: 'Accounts and the student blog are a preview',
      body: 'Logging in, posting, commenting and voting run against a stand-in held in your own browser, not a server. Anything you write here is visible only to you and clearing your browser data will remove it. Sign-in moves to your college Microsoft account before this leaves preview.',
    },
    {
      date: '2026-02-02T00:00:00Z',
      title: 'Files now have an address instead of a folder',
      body: 'Every subject sits at a four-part address — department, year, semester, subject — and each part of it is a page you can link to. The old nested folders are gone, along with the nine clicks it took to reach a file through them.',
    },
    {
      date: '2026-01-19T00:00:00Z',
      title: 'Search covers file names across the whole library',
      body: 'Search from anywhere in the library and it looks inside whichever part of the address you have already chosen. Searching from the top searches everything.',
    },
  ];
}
