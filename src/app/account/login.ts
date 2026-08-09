import { Component, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { InputText } from 'primeng/inputtext';
import { ButtonDirective } from 'primeng/button';
import { Message } from 'primeng/message';
import { Auth, authErrorText } from '../auth';

/**
 * Sign in.
 *
 * Two stages, though most sign-ins only ever show the first. Clerk has Device
 * Trust on by default, so the first attempt from a new browser comes back
 * wanting a code mailed to the reader before it will hand over a session. That
 * is a real check — it stops a stolen password on its own being enough — so the
 * screen asks for the code rather than the app switching the protection off.
 *
 * A returning reader on a browser Clerk already trusts skips straight through
 * and never sees the second stage.
 *
 * Errors come back in Clerk's words. "Password is incorrect" and "Couldn't find
 * your account" are distinctions the reader can act on, and inventing a vaguer
 * message here would only hide them.
 */
@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink, InputText, ButtonDirective, Message],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  /** Where to go afterwards. Set by the route guard that sent us here. */
  readonly next = input<string>();

  protected readonly stage = signal<'credentials' | 'verify'>('credentials');
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly code = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;

    const email = this.email().trim();
    if (!email) return this.error.set('Enter your email address.');
    if (!this.password()) return this.error.set('Enter your password.');

    this.error.set(null);
    this.busy.set(true);
    try {
      const outcome = await this.auth.signIn(email, this.password());
      if (outcome === 'needs-code') {
        this.stage.set('verify');
        return;
      }
      await this.router.navigateByUrl(this.next() ?? '/blog');
    } catch (e) {
      this.error.set(authErrorText(e, 'Could not sign you in. Try again.'));
    } finally {
      // Cleared even on success: navigation can be cancelled by a guard, and a
      // form left disabled with no error is a dead end.
      this.busy.set(false);
    }
  }

  protected async submitCode(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    if (!this.code().trim()) return this.error.set('Enter the code we emailed you.');

    this.error.set(null);
    this.busy.set(true);
    try {
      await this.auth.verifyDevice(this.code().trim());
      await this.router.navigateByUrl(this.next() ?? '/blog');
    } catch (e) {
      this.error.set(authErrorText(e, 'That code was not accepted. Check it and try again.'));
    } finally {
      this.busy.set(false);
    }
  }
}
