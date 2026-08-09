import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { InputText } from 'primeng/inputtext';
import { ButtonDirective } from 'primeng/button';
import { Message } from 'primeng/message';
import { Accounts } from '../accounts';
import { Auth, authErrorText } from '../auth';
import { Catalog } from '../catalog';

/**
 * Register.
 *
 * Two steps, because an email address has to be proved before the account is
 * worth anything: details, then the code that lands in the inbox. Clerk holds
 * the half-made sign-up between them, so a reader who mistypes the code has not
 * lost what they typed on the first screen.
 *
 * <h2>Why the course fields are on this form</h2>
 *
 * The department, year and semester are Documan's questions — Clerk has never
 * heard of them — and they decide which shelf of the library a reader is shown.
 * Asking them here rather than on a screen afterwards is deliberate: anyone who
 * closes the tab between the two would end up with an identity and a row that
 * cannot be scoped to anything, which is precisely the half-registered state
 * this form exists to avoid.
 *
 * They are held locally until the code is accepted, because there is no session
 * to write them under before that, and sent as the first act of the new account.
 *
 * <h2>The captcha element</h2>
 *
 * `#clerk-captcha` in the template is not decoration. Clerk's bot protection is
 * on by default and mounts its widget into that element; without it a sign-up
 * can be refused for reasons that read as nothing at all.
 */
@Component({
  selector: 'app-register',
  imports: [FormsModule, RouterLink, InputText, ButtonDirective, Message],
  templateUrl: './register.html',
  styleUrl: './login.css',
})
export class Register {
  private readonly auth = inject(Auth);
  private readonly accounts = inject(Accounts);
  private readonly catalog = inject(Catalog);
  private readonly router = inject(Router);

  protected readonly departments = this.catalog.departments;
  protected readonly years = this.catalog.years;
  protected readonly semesters = this.catalog.semesters;

  /** Which half of the form is showing. */
  protected readonly stage = signal<'details' | 'verify'>('details');

  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly firstName = signal('');
  protected readonly lastName = signal('');
  protected readonly departmentId = signal<number | null>(null);
  protected readonly yearId = signal<number | null>(null);
  protected readonly semesterId = signal<number | null>(null);
  protected readonly acceptedTerms = signal(false);

  protected readonly code = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  /** Shown above the code field so it is obvious where to look. */
  protected readonly sentTo = computed(() => this.email().trim());

  protected asId(event: Event): number | null {
    const value = (event.target as HTMLSelectElement).value;
    return value === '' ? null : Number(value);
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  /**
   * Step one. Everything is validated here rather than after verification,
   * because a reader who has already proved their email should not then be told
   * their password was too short and be sent round again.
   */
  protected async submitDetails(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;

    const problem = this.firstProblem();
    if (problem !== null) return this.error.set(problem);

    this.error.set(null);
    this.busy.set(true);
    try {
      await this.auth.startSignUp({
        email: this.email().trim(),
        password: this.password(),
        firstName: this.firstName().trim(),
        lastName: this.lastName().trim(),
      });
      this.stage.set('verify');
    } catch (e) {
      this.error.set(authErrorText(e, 'Could not start registration. Try again.'));
    } finally {
      this.busy.set(false);
    }
  }

  /**
   * Step two, and the point at which the account becomes real: the code is
   * accepted, a session exists, and the course details collected on the first
   * screen are written under it.
   *
   * A failure to save those details is reported but does not undo the
   * registration — the account exists and works, it is simply unfiled, and
   * throwing the identity away over it would be worse.
   */
  protected async submitCode(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    if (!this.code().trim()) return this.error.set('Enter the code we emailed you.');

    this.error.set(null);
    this.busy.set(true);
    try {
      await this.auth.verifyEmail(this.code().trim());
      const failure = await this.accounts.completeProfile({
        departmentId: this.departmentId()!,
        yearId: this.yearId()!,
        semesterId: this.semesterId()!,
        acceptedTermsOfService: this.acceptedTerms(),
      });
      if (failure !== null) {
        this.error.set(`${failure} You are signed in; set your course from your account.`);
        return;
      }
      await this.router.navigateByUrl('/blog');
    } catch (e) {
      this.error.set(authErrorText(e, 'That code was not accepted. Check it and try again.'));
    } finally {
      this.busy.set(false);
    }
  }

  /** One message at a time, in the order the fields appear. */
  private firstProblem(): string | null {
    if (!this.email().trim()) return 'Enter your email address.';
    if (!this.password()) return 'Choose a password.';
    if (!this.firstName().trim()) return 'Enter your first name.';
    if (!this.lastName().trim()) return 'Enter your last name.';
    if (this.departmentId() === null) return 'Choose your department.';
    if (this.yearId() === null) return 'Choose your year.';
    if (this.semesterId() === null) return 'Choose your semester.';
    if (!this.acceptedTerms()) return 'You need to accept the terms to register.';
    return null;
  }
}
