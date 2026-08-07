import { Component, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { InputText } from 'primeng/inputtext';
import { ButtonDirective } from 'primeng/button';
import { Message } from 'primeng/message';
import { Accounts } from '../accounts';

/**
 * Sign in.
 *
 * The page is honest about being a stand-in, in the interface's own voice and
 * above the form rather than in small print under it — someone about to type a
 * password deserves to know before they type it, not after.
 *
 * The seeded accounts are offered as buttons because the roles are the point:
 * the gates around posting, moderation and the admin console cannot be judged
 * without being able to arrive as each kind of person. They disappear with the
 * stand-in.
 */
@Component({
  selector: 'app-login',
  imports: [RouterLink, FormsModule, InputText, ButtonDirective, Message],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private readonly accounts = inject(Accounts);
  private readonly router = inject(Router);

  /** Where to go after signing in. Set by the route guard that sent us here. */
  readonly next = input<string>();

  protected readonly username = signal('');
  protected readonly password = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly examples = this.accounts.examples;

  protected submit(event: Event): void {
    event.preventDefault();
    const failure = this.accounts.signIn(this.username(), this.password());
    this.error.set(failure);
    if (!failure) this.router.navigateByUrl(this.next() ?? '/blog');
  }

  /** Fill the form from an example rather than signing in behind the reader's
   * back, so the flow they see is the flow everyone else gets. */
  protected use(username: string): void {
    this.username.set(username);
    this.password.set('preview');
    this.error.set(null);
  }
}
