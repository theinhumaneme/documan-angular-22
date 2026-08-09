import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { initialiseClerk } from './app/auth';

/**
 * Restore the session, then start the app.
 *
 * Only does anything for a browser that has signed in before; for everyone else
 * it returns immediately and Clerk is never fetched. When there is a session,
 * rendering before it is restored would draw a signed-out header at someone who
 * is not, and bounce them off any guarded route they arrived on.
 *
 * A failure is logged and the app starts anyway. Signing in is broken at that
 * point, but the library and the blog need no account and there is no reason to
 * show a blank page to a reader who was not going to sign in.
 */
initialiseClerk()
  .catch((err) => console.error('Clerk could not be initialised', err))
  .finally(() => bootstrapApplication(App, appConfig).catch((err) => console.error(err)));
