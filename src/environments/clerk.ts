/**
 * Which Clerk instance this build authenticates against.
 *
 * The publishable key is public by design — it is shipped to every browser and
 * identifies the instance, not the holder. Clerk's secret key is the one that
 * must never appear here, and nothing in this application needs it: the browser
 * proves who it is with a session token, and the API verifies that token against
 * Clerk's published signing keys. There is no server-to-server call and so no
 * credential to keep.
 *
 * The key encodes the instance's frontend host, which is where the API's issuer
 * and key-set URLs come from:
 *
 *   pk_test_…              base64 of `fleet-lizard-10.clerk.accounts.dev$`
 *   issuer / jwks          https://fleet-lizard-10.clerk.accounts.dev
 *
 * `pk_test_` is a development instance. A production one issues `pk_live_` with
 * a different host, and the API's `CLERK_ISSUER_URI` has to move with it — the
 * two are one setting split across two services.
 */
export interface ClerkConfig {
  publishableKey: string;
  /**
   * The JWT template the API expects.
   *
   * Clerk's default session token carries almost nothing — a subject, a session
   * id, an issuer and an expiry. It cannot say who the person is. A template
   * adds the claims the server needs to provision a row, and asking for it by
   * name here is what makes `getToken` return that shape instead of the bare
   * one. Configured once in the Clerk dashboard; see the README note below.
   */
  jwtTemplate: string;
}

export const clerk: ClerkConfig = {
  publishableKey: '<>YOUR_PUBLISHABLE_KEY_HERE<>',
  jwtTemplate: 'documan',
};
