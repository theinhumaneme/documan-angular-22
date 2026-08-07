import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { Checkbox } from 'primeng/checkbox';
import { ButtonDirective } from 'primeng/button';
import { Message } from 'primeng/message';
import { Accounts } from '../accounts';
import { Catalog } from '../catalog';

/**
 * Create an account.
 *
 * The address comes first and the name second, because the address is what
 * files a student against a course and is the only part of the form that
 * affects what they see afterwards.
 *
 * Validation lives in `Accounts.register` rather than here, so the same rules
 * apply whatever calls it, and this component's job is only to show what came
 * back. One message at a time, at the top of the form, next to the submit that
 * produced it.
 */
@Component({
  selector: 'app-register',
  imports: [RouterLink, FormsModule, InputText, Select, Checkbox, ButtonDirective, Message],
  templateUrl: './register.html',
})
export class Register {
  private readonly accounts = inject(Accounts);
  private readonly catalog = inject(Catalog);
  private readonly router = inject(Router);

  protected readonly departments = this.catalog.departments;
  protected readonly years = this.catalog.years;
  protected readonly semesters = this.catalog.semesters;
  protected readonly catalogLoading = this.catalog.loading;

  protected readonly username = signal('');
  protected readonly firstName = signal('');
  protected readonly lastName = signal('');
  protected readonly email = signal('');
  protected readonly departmentId = signal<number | null>(null);
  protected readonly yearId = signal<number | null>(null);
  protected readonly semesterId = signal<number | null>(null);
  protected readonly acceptedTerms = signal(false);
  protected readonly error = signal<string | null>(null);

  protected submit(event: Event): void {
    event.preventDefault();
    const failure = this.accounts.register({
      username: this.username(),
      firstName: this.firstName(),
      lastName: this.lastName(),
      email: this.email(),
      departmentId: this.departmentId(),
      yearId: this.yearId(),
      semesterId: this.semesterId(),
      acceptedTerms: this.acceptedTerms(),
    });
    this.error.set(failure);
    // Registering signs you in, so the useful next screen is the blog rather
    // than a confirmation nobody reads.
    if (!failure) this.router.navigate(['/blog']);
  }
}
