import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonDirective } from 'primeng/button';

/**
 * The two dead ends.
 *
 * Both live in one file because they are the same page with a different
 * sentence, and splitting them would mean maintaining two copies of the
 * markup to say "you cannot get there from here" twice.
 *
 * Neither apologises and neither is vague. A 404 says which kinds of URL are
 * real, because the addresses in this app are guessable and a reader who
 * mistyped one can fix it. A 403 says what is missing rather than implying the
 * reader did something wrong.
 */
@Component({
  selector: 'app-not-found',
  imports: [RouterLink, ButtonDirective],
  template: `
    <section class="wrap">
      <div class="state">
        <h2>No page at this address</h2>
        <p>
          Library addresses have up to four parts — department, year, semester, subject — as in
          <b>/CSE/III/I/OS</b>. Anything longer is not an address, and this is not one of the
          sections either.
        </p>
        <p class="state__action">
          <a pButton severity="contrast" routerLink="/">Go to the library</a>
        </p>
      </div>
    </section>
  `,
})
export class NotFound {}

@Component({
  selector: 'app-forbidden',
  imports: [RouterLink, ButtonDirective],
  template: `
    <section class="wrap">
      <div class="state">
        <h2>You do not have access to this page</h2>
        <p>
          This page is for moderators and admins. Your account is signed in, so there is nothing to
          retry — ask an admin if you need it.
        </p>
        <p class="state__action">
          <a pButton severity="contrast" routerLink="/">Go to the library</a>
        </p>
      </div>
    </section>
  `,
})
export class Forbidden {}
