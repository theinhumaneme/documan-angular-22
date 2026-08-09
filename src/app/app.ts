import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Toolbar } from 'primeng/toolbar';
import { Menu } from 'primeng/menu';
import { MenuItem } from 'primeng/api';
import { ButtonDirective } from 'primeng/button';
import { Accounts } from './accounts';

/** The year the Flask app first served a file. */
const FOUNDED = 2020;

/**
 * The shell.
 *
 * The masthead carries two different things and keeps them apart. The section
 * links say where you are in the product; the account area on the right says
 * who you are. Mixing them would make logging out read as a fourth section.
 *
 * Nothing here uses amber. That colour marks the academic address and only the
 * address, so the current section is marked with a rule in paper instead.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Toolbar, Menu, ButtonDirective],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly accounts = inject(Accounts);
  private readonly router = inject(Router);

  /**
   * The copyright range. Documan has been running since the Flask app in 2020;
   * the far end is today, so the footer does not go stale on 1 January.
   */
  protected readonly copyright = `${FOUNDED}–${new Date().getFullYear()}`;
  protected readonly user = this.accounts.user;
  protected readonly signedIn = this.accounts.signedIn;

  /**
   * Shown on the account button. Initials by design: profile pictures are not a feature, so there
   * is no image to fall back from and no upload path to build one.
   */
  protected readonly initials = computed(() => {
    const me = this.user();
    if (!me) return '';
    return `${me.firstName.charAt(0)}${me.lastName.charAt(0)}`.toUpperCase();
  });

  /**
   * The account menu, as a signal so that a permission change — a moderator
   * granting posting, say — adds the entry without needing a reload.
   */
  protected readonly menu = computed<MenuItem[]>(() => {
    const me = this.user();
    if (!me) return [];
    const items: MenuItem[] = [
      { label: 'Your account', routerLink: '/account' },
      { label: 'Favourites', routerLink: '/favourites' },
    ];
    if (this.accounts.canPost()) {
      items.push({ label: 'Write a post', routerLink: '/blog/new' });
    }
    if (this.accounts.canUpload()) {
      items.push({ separator: true }, { label: 'Library management', routerLink: '/manage' });
    }
    if (this.accounts.isModerator()) {
      items.push({ label: 'Moderation', routerLink: '/moderation' });
    }
    if (this.accounts.isAdmin()) {
      items.push({ label: 'Admin console', routerLink: '/admin' });
    }
    items.push({ separator: true }, { label: 'Log out', command: () => this.logOut() });
    return items;
  });

  private logOut(): void {
    this.accounts.signOut();
    this.router.navigate(['/']);
  }
}
