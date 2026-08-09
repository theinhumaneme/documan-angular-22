import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { Accounts } from './accounts';

/**
 * The URL is the academic address, so the address is the route:
 * `/CSE/III/I/CT`. Each shorter prefix is a valid, shareable page.
 *
 * Because the address occupies the root namespace, every static route has to be
 * declared above `:dept` or it will be read as a department code. That is the
 * one ordering rule in this file, and breaking it fails confusingly rather than
 * loudly: `/blog` would render an empty shelf instead of the feed.
 */

/**
 * Gate a route on something the reader is, or may do.
 *
 * One factory rather than four near-identical guards, so the redirect rule is
 * written once. Anyone not signed in goes to `/login` carrying the page they
 * wanted, so signing in resumes instead of dumping them at home. Someone who is
 * signed in and merely lacks the role gets 403 — sending them to login would
 * imply that signing in again would help.
 *
 * These shape the interface. They are not a security boundary: the store they
 * consult lives in the reader's own browser. Real enforcement belongs on the
 * endpoints, which is a backend change.
 */
function gate(allowed: (accounts: Accounts) => boolean): CanActivateFn {
  return async (_route, state) => {
    const accounts = inject(Accounts);
    const router = inject(Router);
    // Wait for the server to say who this is. Reading the signal synchronously
    // answers "signed out" for every direct navigation, because the request has
    // not returned yet — see Accounts.settled().
    await accounts.settled();
    if (allowed(accounts)) return true;
    return accounts.signedIn()
      ? router.createUrlTree(['/forbidden'])
      : router.createUrlTree(['/login'], { queryParams: { next: state.url } });
  };
}

const signedIn = gate((a) => a.signedIn());
const mayPost = gate((a) => a.canPost());
const mayUpload = gate((a) => a.canUpload());
const moderator = gate((a) => a.isModerator());
const admin = gate((a) => a.isAdmin());

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./finder/finder').then((m) => m.Finder),
  },

  /* --- Account ------------------------------------------------------- */
  {
    path: 'account',
    canActivate: [signedIn],
    loadComponent: () => import('./account/profile').then((m) => m.Profile),
  },
  {
    path: 'register',
    loadComponent: () => import('./account/register').then((m) => m.Register),
  },
  {
    path: 'login',
    loadComponent: () => import('./account/login').then((m) => m.Login),
  },

  /* --- Student blog -------------------------------------------------- */
  {
    path: 'blog',
    loadComponent: () => import('./blog/feed').then((m) => m.Feed),
  },
  // Above `blog/:postId`, or "new" is read as a post id.
  {
    path: 'blog/new',
    canActivate: [mayPost],
    loadComponent: () => import('./blog/post-editor').then((m) => m.PostEditor),
  },
  {
    path: 'blog/:postId/edit',
    canActivate: [signedIn],
    loadComponent: () => import('./blog/post-editor').then((m) => m.PostEditor),
  },
  {
    path: 'blog/:postId',
    loadComponent: () => import('./blog/post-page').then((m) => m.PostPage),
  },
  {
    path: 'favourites',
    canActivate: [signedIn],
    loadComponent: () => import('./blog/favourites').then((m) => m.Favourites),
  },

  /* --- Consoles ------------------------------------------------------ */
  {
    path: 'moderation',
    canActivate: [moderator],
    loadComponent: () => import('./console/moderation').then((m) => m.Moderation),
  },
  {
    path: 'admin',
    canActivate: [admin],
    loadComponent: () => import('./console/admin').then((m) => m.Admin),
  },
  // Uploading is the maintainer's job; moderators and admins outrank them and
  // so reach it too.
  {
    path: 'manage',
    canActivate: [mayUpload],
    loadComponent: () => import('./library/library-page').then((m) => m.LibraryManagement),
  },
  // The upload console was a form that chose an address, a subject and a
  // section, and then posted one file. The drive does all of that and can also
  // see what is already there, so the console had nothing left that was not a
  // worse version of a screen beside it. Kept as a redirect because the path
  // has been linked to from the consoles and from the account menu.
  { path: 'upload', redirectTo: 'manage', pathMatch: 'full' },
  { path: 'drive', redirectTo: 'manage', pathMatch: 'full' },

  /* --- Static -------------------------------------------------------- */
  {
    path: 'announcements',
    loadComponent: () => import('./pages/announcements').then((m) => m.Announcements),
  },
  {
    path: 'terms',
    loadComponent: () => import('./pages/terms').then((m) => m.Terms),
  },
  {
    path: 'forbidden',
    loadComponent: () => import('./pages/not-found').then((m) => m.Forbidden),
  },

  /* --- The address. Everything above this line stays reachable. ------- */
  {
    path: ':dept',
    loadComponent: () => import('./finder/finder').then((m) => m.Finder),
  },
  {
    path: ':dept/:yr',
    loadComponent: () => import('./finder/finder').then((m) => m.Finder),
  },
  {
    path: ':dept/:yr/:sem',
    loadComponent: () => import('./finder/finder').then((m) => m.Finder),
  },
  {
    path: ':dept/:yr/:sem/:code',
    loadComponent: () => import('./subject/subject-page').then((m) => m.SubjectPage),
  },
  // A five-segment URL is neither an address nor a section. Say so, rather than
  // redirecting home — which reads as the link having worked.
  {
    path: '**',
    loadComponent: () => import('./pages/not-found').then((m) => m.NotFound),
  },
];
