import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { ButtonDirective } from 'primeng/button';
import { Message } from 'primeng/message';
import { Tag } from 'primeng/tag';
import { formatDate } from '../api';
import { Accounts } from '../accounts';
import { Catalog } from '../catalog';

/**
 * My account.
 *
 * Two halves that must not be confused. The form is what the holder controls:
 * their name, email and the course they are filed under. The panel below it is
 * what has been granted to them — role, posting, commenting, verification —
 * which only a moderator can change. Showing the grants as read-only text
 * rather than as disabled switches avoids implying they are one click away.
 *
 * The form is seeded from the signed-in account once, on construction, rather
 * than tracking it: a field that rewrites itself under the cursor because
 * something upstream changed is worse than a stale one.
 */
@Component({
  selector: 'app-account-page',
  imports: [RouterLink, FormsModule, InputText, Select, ButtonDirective, Message, Tag],
  templateUrl: './account-page.html',
  styleUrl: './account-page.css',
})
export class AccountPage {
  private readonly accounts = inject(Accounts);
  private readonly catalog = inject(Catalog);

  protected readonly user = this.accounts.user;
  protected readonly departments = this.catalog.departments;
  protected readonly years = this.catalog.years;
  protected readonly semesters = this.catalog.semesters;
  protected readonly catalogLoading = this.catalog.loading;
  protected readonly formatDate = formatDate;

  private readonly me = this.accounts.user();

  protected readonly firstName = signal(this.me?.firstName ?? '');
  protected readonly lastName = signal(this.me?.lastName ?? '');
  protected readonly email = signal(this.me?.email ?? '');
  protected readonly departmentId = signal<number | null>(this.me?.department?.id ?? null);
  protected readonly yearId = signal<number | null>(this.me?.year?.id ?? null);
  protected readonly semesterId = signal<number | null>(this.me?.semester?.id ?? null);

  protected readonly error = signal<string | null>(null);
  protected readonly saved = signal(false);

  protected submit(event: Event): void {
    event.preventDefault();
    const failure = this.accounts.updateSelf({
      firstName: this.firstName(),
      lastName: this.lastName(),
      email: this.email(),
      departmentId: this.departmentId(),
      yearId: this.yearId(),
      semesterId: this.semesterId(),
    });
    this.error.set(failure);
    this.saved.set(!failure);
  }
}
