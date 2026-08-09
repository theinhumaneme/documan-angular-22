import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpInterceptorFn } from '@angular/common/http';
import { from, switchMap } from 'rxjs';
import type { Clerk } from '@clerk/clerk-js';
import { clerk as config } from '../environments/clerk';
import { API } from './api';

/**
 * Signing in, signing up, and the token every write carries.
 *
 * Clerk owns the credential; this application never sees a password, only
 * whether Clerk accepted one. Who the reader is *to Documan* — their row, their
 * role, what they may post — remains the server's answer, read from `/user/me`
 * by `accounts.ts`. That split is unchanged from the identity provider this
 * replaced, and it is why swapping the provider touched only this file.
 *
 * <h2>Why the headless API rather than Clerk's components</h2>
 *
 * Clerk ships mounted UI — `openSignIn()` and friends — which is most of what
 * people buy it for. This uses the flow API underneath instead, because the
 * sign-up form has to collect a department, a year and a semester alongside the
 * email and password. Those are Documan's questions, not Clerk's; a hosted form
 * cannot ask them, and asking them on a second screen afterwards means a reader
 * who closes the tab is left half-registered, with an identity and no row worth
 * having.
 *
 * The cost is that the sign-in and sign-up screens are ours to build and
 * maintain, including the states a hosted form would have handled: an
 * unverified email, a code that has expired, a password Clerk considers too
 * weak. Each of those comes back as an error to render rather than a screen
 * somebody else designed.
 *
 * <h2>Why it loads on demand</h2>
 *
 * Reading Documan needs no account and most visits never sign in, so the
 * library is fetched at exactly two moments: when a reader opens a page that
 * needs it, and at startup when this browser has signed in before. `SIGNED_IN`
 * marks the second case. Clerk keeps its own session cookie and could be asked
 * instead — but only by loading it, which is the thing being avoided.
 */

/** Set while a session exists, so startup knows whether to load Clerk at all. */
const SIGNED_IN = 'documan.clerk';

/** Mirrors Clerk's session into a signal. Written wherever the session changes. */
const account = signal<{ name: string | null; email: string | null } | null>(null);

let client: Clerk | null = null;
let loading: Promise<Clerk> | null = null;

/**
 * Load and initialise Clerk, once.
 *
 * A rejected promise is not cached: `??=` alone would hand every later caller
 * the same failure without retrying, so one dropped chunk would disable sign-in
 * for the rest of the page's life.
 */
export function loadClerk(): Promise<Clerk> {
  loading ??= build().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

function build(): Promise<Clerk> {
  return import('@clerk/clerk-js').then(async (module) => {
    const instance = new module.Clerk(config.publishableKey);
    await instance.load({});
    client = instance;
    // Clerk publishes every session change — sign-in, sign-out, expiry, and the
    // same account acting in another tab. Listening is what keeps the interface
    // honest without anything having to poll or remember to refresh.
    instance.addListener(() => syncAccount());
    syncAccount();
    return instance;
  });
}

function syncAccount(): void {
  const user = client?.user;
  if (user) {
    account.set({
      name: [user.firstName, user.lastName].filter(Boolean).join(' ') || null,
      email: user.primaryEmailAddress?.emailAddress ?? null,
    });
    localStorage.setItem(SIGNED_IN, '1');
  } else {
    account.set(null);
    localStorage.removeItem(SIGNED_IN);
  }
}

/**
 * Restore an existing session before the app renders, on the loads where there
 * is one. Rendering first would flash a signed-out header at someone who is
 * not. For everyone else this returns immediately and Clerk is never fetched.
 */
export async function initialiseClerk(): Promise<void> {
  if (localStorage.getItem(SIGNED_IN) === null) return;
  await loadClerk();
}

/** What the sign-up form collects before Clerk will create anything. */
export interface SignUpDetails {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

@Injectable({ providedIn: 'root' })
export class Auth {
  readonly signedIn = computed(() => account() !== null);
  readonly displayName = computed(() => account()?.name ?? null);
  readonly email = computed(() => account()?.email ?? null);

  /**
   * Sign in with an email and a password.
   *
   * Resolves `'done'` when a session exists, or `'needs-code'` when Clerk wants
   * a code emailed to the reader before it will trust this device — see
   * {@link verifyDevice}. A wrong password or unknown address throws, carrying
   * Clerk's own message.
   *
   * <h3>Device Trust</h3>
   *
   * Clerk enables Device Trust by default, and it is the reason the first
   * sign-in from any new browser comes back `needs_client_trust` rather than
   * `complete`. That is not a misconfiguration to switch off: it is the check
   * that stops a stolen password alone being enough, by also requiring the inbox.
   * The first version of this method treated every non-complete status as
   * unhandled and threw, so registration worked and signing in afterwards never
   * could.
   *
   * `needs_second_factor` is folded in with it because the recovery is identical
   * — mail a code, take a code — and the two differ only in why Clerk asked.
   */
  async signIn(email: string, password: string): Promise<'done' | 'needs-code'> {
    const instance = await loadClerk();
    const attempt = await instance.client!.signIn.create({ identifier: email, password });

    if (attempt.status === 'complete') {
      await instance.setActive({ session: attempt.createdSessionId });
      syncAccount();
      return 'done';
    }

    if (attempt.status === 'needs_client_trust' || attempt.status === 'needs_second_factor') {
      const emailFactor = attempt.supportedSecondFactors?.find(
        (factor) => factor.strategy === 'email_code',
      );
      if (!emailFactor) {
        // Clerk wants a second factor this app cannot present — an authenticator
        // app, say. Naming the strategies is more use than naming the status.
        const offered = attempt.supportedSecondFactors?.map((f) => f.strategy).join(', ');
        throw new Error(`This account needs a second factor this app cannot do yet (${offered}).`);
      }
      await instance.client!.signIn.prepareSecondFactor({
        strategy: 'email_code',
        emailAddressId: emailFactor.emailAddressId,
      });
      return 'needs-code';
    }

    throw new Error(`Sign-in needs a step this app does not handle yet (${attempt.status}).`);
  }

  /**
   * Finish a sign-in that asked for a device-trust or second-factor code.
   *
   * Separate from {@link verifyEmail}, which finishes a *registration*. They
   * take the same thing from the reader and mean different things to Clerk: one
   * proves the address is real, the other proves this browser is theirs.
   */
  async verifyDevice(code: string): Promise<void> {
    const instance = await loadClerk();
    const attempt = await instance.client!.signIn.attemptSecondFactor({
      strategy: 'email_code',
      code,
    });
    if (attempt.status !== 'complete') {
      throw new Error(`That did not finish the sign-in (${attempt.status}). Check the code.`);
    }
    await instance.setActive({ session: attempt.createdSessionId });
    syncAccount();
  }

  /**
   * Begin registration. Creates the Clerk user and sends a verification code;
   * no session exists until {@link verifyEmail} accepts that code.
   *
   * The two halves are separate because the address has to be proved before an
   * account is worth anything — an unverified sign-up is how one person claims
   * another's identity, and how the blog fills with accounts nobody can reach.
   */
  async startSignUp(details: SignUpDetails): Promise<void> {
    const instance = await loadClerk();
    await instance.client!.signUp.create({
      emailAddress: details.email,
      password: details.password,
      firstName: details.firstName,
      lastName: details.lastName,
    });
    await instance.client!.signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
  }

  /** Finish registration with the emailed code. Resolves once signed in. */
  async verifyEmail(code: string): Promise<void> {
    const instance = await loadClerk();
    const attempt = await instance.client!.signUp.attemptEmailAddressVerification({ code });
    if (attempt.status !== 'complete') {
      throw new Error(
        `Registration is not finished (${attempt.status}). Check the code and retry.`,
      );
    }
    await instance.setActive({ session: attempt.createdSessionId });
    syncAccount();
  }

  async signOut(): Promise<void> {
    const instance = await loadClerk();
    await instance.signOut();
    syncAccount();
  }

  /**
   * A token for the API, or null when nobody is signed in.
   *
   * Asked for by template rather than bare, because the default session token
   * says only that *someone* is signed in — the server cannot provision a row
   * from it. Clerk caches and refreshes behind this call, so it is cheap enough
   * to make on every request rather than holding a token here and having to
   * decide when it has gone stale.
   *
   * Returns null rather than loading Clerk when it is not already loaded: that
   * combination means nobody has signed in on this page, and fetching the
   * library to confirm it would defeat deferring it.
   */
  async token(): Promise<string | null> {
    const session = client?.session;
    if (!session) return null;
    try {
      return await session.getToken({ template: config.jwtTemplate });
    } catch (error) {
      // Degrade to anonymous rather than taking every request down with it.
      //
      // This threw once, in the worst possible way. A missing JWT template made
      // `getToken` reject, the interceptor propagated that instead of a request,
      // and so *every* call to the API failed — reading the blog included, for a
      // signed-in reader only. The symptom was an app that broke the moment you
      // registered, and an error about saving a profile that had nothing to do
      // with profiles.
      //
      // Without a header the server treats the caller as anonymous: reads still
      // work, writes get an honest 401. That is a bad state, but it is a legible
      // one, and it is not the whole application.
      reportTokenFailure(error);
      return null;
    }
  }
}

/**
 * Logged once rather than per request.
 *
 * Every screen makes several API calls, so a failure that repeats per request
 * buries the console under the same line and hides whatever came before it —
 * which is exactly what happened the first time this bit. The cause is almost
 * always configuration, so the first report is the informative one.
 */
let tokenFailureReported = false;

function reportTokenFailure(error: unknown): void {
  if (tokenFailureReported) return;
  tokenFailureReported = true;
  console.error(
    `Clerk could not issue a token for the "${config.jwtTemplate}" template, so requests are ` +
      'being sent without one. Check that a JWT template of that name exists in the Clerk ' +
      'dashboard and emits email, given_name and family_name.',
    error,
  );
}

/**
 * Attaches the bearer token to API calls.
 *
 * Scoped to `/api/v1` so a request to anywhere else — a template, an asset, a
 * third party — never carries a credential minted for this API. Anonymous
 * requests pass through untouched: reading the library and the blog needs no
 * token, and the server treats a missing header as an anonymous reader rather
 * than an error.
 */
export const bearerInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(API)) {
    return next(request);
  }
  const auth = inject(Auth);
  return from(auth.token()).pipe(
    switchMap((token) =>
      next(
        token === null
          ? request
          : request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }),
      ),
    ),
  );
};

/**
 * Clerk's errors carry a list of problems, each with a message written for the
 * reader. The first is the one to show; the rest repeat it per field.
 */
export function authErrorText(error: unknown, fallback: string): string {
  if (typeof error === 'object' && error !== null && 'errors' in error) {
    const errors = (error as { errors: unknown }).errors;
    if (Array.isArray(errors) && errors.length > 0) {
      const first = errors[0] as { longMessage?: string; message?: string };
      return first.longMessage ?? first.message ?? fallback;
    }
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
