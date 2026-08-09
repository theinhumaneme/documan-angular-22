import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonDirective } from 'primeng/button';
import { Message } from 'primeng/message';
import { Accounts } from '../accounts';
import { Catalog } from '../catalog';

/**
 * Your account: who the server thinks you are, and the one thing you can change.
 *
 * This exists because registration can leave a reader half-filed. The sign-up
 * form collects a department, year and semester, but it can only send them once
 * a session exists — and if that call fails, the account is real and the course
 * is not. Until this page there was nowhere to finish, while the error message
 * cheerfully said "set your course from your account".
 *
 * It is also the only place a reader can see why they cannot post yet. The blog
 * says "a moderator has not granted you posting", which is true and says nothing
 * about who to ask or whether anything is wrong; the permissions below at least
 * make the state visible.
 *
 * Name and email are shown but not editable. Clerk owns them, and a form here
 * that appeared to change them would either lie or need to write back to an
 * identity provider that is not this application's to write to.
 */
@Component({
  selector: 'app-profile',
  imports: [RouterLink, ButtonDirective, Message],
  templateUrl: './profile.html',
  styleUrl: './login.css',
})
export class Profile {
  private readonly accounts = inject(Accounts);
  private readonly catalog = inject(Catalog);

  protected readonly me = this.accounts.user;
  protected readonly departments = this.catalog.departments;
  protected readonly years = this.catalog.years;
  protected readonly semesters = this.catalog.semesters;

  protected readonly saved = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  /**
   * Seeded from the server and then owned by the form, so the selects show what
   * is filed today rather than starting blank on a reader who has already
   * answered.
   *
   * `linkedSignal` rather than a `signal` written from a `computed`. The first
   * version did the latter and Angular refused it — NG0600, writing to a signal
   * inside a computed — which threw while the template was evaluating its
   * condition, so neither branch rendered and the page was a heading with
   * nothing under it. This is the construct for exactly this shape: derived
   * from a source, still writable.
   */
  protected readonly departmentId = linkedSignal(() => this.me()?.department?.id ?? null);
  protected readonly yearId = linkedSignal(() => this.me()?.year?.id ?? null);
  protected readonly semesterId = linkedSignal(() => this.me()?.semester?.id ?? null);

  /** The gap this page exists to close. */
  protected readonly unfiled = computed(() => {
    const me = this.me();
    return me !== null && (me.department === null || me.year === null || me.semester === null);
  });

  /** The template reads this; it is now a plain pass-through with no side effect. */
  protected readonly current = computed(() => this.me());

  protected asId(event: Event): number | null {
    const value = (event.target as HTMLSelectElement).value;
    return value === '' ? null : Number(value);
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;

    if (this.departmentId() === null) return this.error.set('Choose your department.');
    if (this.yearId() === null) return this.error.set('Choose your year.');
    if (this.semesterId() === null) return this.error.set('Choose your semester.');

    this.error.set(null);
    this.saved.set(false);
    this.busy.set(true);
    try {
      const failure = await this.accounts.completeProfile({
        departmentId: this.departmentId()!,
        yearId: this.yearId()!,
        semesterId: this.semesterId()!,
        // Accepting the terms is part of registering; this screen edits the
        // course, so it preserves the answer rather than quietly re-asking it.
        acceptedTermsOfService: this.me()?.acceptedTerms ?? true,
      });
      if (failure !== null) this.error.set(failure);
      else this.saved.set(true);
    } finally {
      this.busy.set(false);
    }
  }
}
