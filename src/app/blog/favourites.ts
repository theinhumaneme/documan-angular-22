import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonDirective } from 'primeng/button';
import { Tag } from 'primeng/tag';
import { FileItem, extensionOf, formatSize } from '../api';
import { Accounts } from '../accounts';
import { Community } from '../community';
import { PostSummary } from './post-summary';

/**
 * Favourites: the posts and files this reader starred.
 *
 * Both kinds on one page, because "the things I saved" is a single idea to the
 * person who saved them even though the server keeps them in two tables.
 */
@Component({
  selector: 'app-favourites',
  imports: [RouterLink, ButtonDirective, Tag, PostSummary],
  template: `
    <section class="head-band">
      <div class="wrap">
        <span class="label head-band__eyebrow">Account</span>
        <h1 class="head-band__title">Favourites</h1>
        <p class="head-band__standfirst">Posts and files you starred, newest first.</p>
      </div>
    </section>

    <section class="wrap">
      <span class="label section-label"
        >{{ posts().length }} {{ posts().length === 1 ? 'post' : 'posts' }}</span
      >
      @if (posts().length === 0) {
        <p class="empty">
          No starred posts yet. Open a post and choose <b>Star</b> to keep it here.
        </p>
      } @else {
        <ul class="ledger">
          @for (post of posts(); track post.id) {
            <li><app-post-summary [post]="post" /></li>
          }
        </ul>
      }

      <span class="label section-label"
        >{{ files().length }} {{ files().length === 1 ? 'file' : 'files' }}</span
      >
      @if (files().length === 0) {
        <p class="empty">
          No starred files yet. Star a file from any subject to keep it here —
          <a routerLink="/">start from the library</a>.
        </p>
      } @else {
        <ul class="ledger">
          @for (file of files(); track file.id) {
            <li class="file">
              <p-tag severity="contrast" [value]="extensionOf(file.name)" />
              <span class="file__body">
                <span class="file__name">{{ file.name }}</span>
                <span class="data">{{ formatSize(file.size) }}</span>
              </span>
              <button
                type="button"
                class="unstar"
                [attr.aria-label]="'Remove ' + file.name + ' from favourites'"
                (click)="unstar(file)"
              >
                Remove
              </button>
              <a
                pButton
                severity="contrast"
                [href]="file.objectURL"
                [attr.download]="file.name"
                [attr.aria-label]="'Download ' + file.name"
                >Download</a
              >
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    .empty {
      color: var(--slate);
      max-width: 34rem;
      padding-block: var(--s3) var(--s5);
    }

    .file {
      display: flex;
      align-items: center;
      gap: var(--s4);
    }

    .file__body {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: var(--s1);
      /* Lets a long name shrink instead of pushing the actions off the row. */
      min-width: 0;
    }

    .file__name {
      overflow-wrap: anywhere;
    }

    .unstar {
      background: none;
      border: 0;
      padding: 0;
      font: inherit;
      font-size: var(--t-small);
      color: var(--slate);
      text-decoration: underline;
      cursor: pointer;
    }

    .unstar:hover {
      color: var(--ink);
    }
  `,
})
export class Favourites {
  private readonly accounts = inject(Accounts);
  private readonly community = inject(Community);

  protected readonly posts = this.community.favourites;
  protected readonly files = computed(() => this.accounts.user()?.favouriteFiles ?? []);
  protected readonly extensionOf = extensionOf;
  protected readonly formatSize = formatSize;

  /** The toggle is symmetric, so removing is starring an already-starred file. */
  protected unstar(file: FileItem): void {
    this.accounts.toggleFavouriteFile(file);
  }
}
