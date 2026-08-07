import { Component } from '@angular/core';

/**
 * Privacy and terms.
 *
 * Kept short and in plain terms because the audience is students accepting it
 * at registration, and a page nobody can read is not consent. The section
 * about the preview is first: it is the part that actually affects anyone
 * using the app today.
 */
@Component({
  selector: 'app-terms',
  template: `
    <section class="head-band">
      <div class="wrap">
        <span class="label head-band__eyebrow">Privacy and terms</span>
        <h1 class="head-band__title">What Documan does with your work and your data</h1>
      </div>
    </section>

    <section class="wrap terms">
      <h2>While accounts are a preview</h2>
      <p>
        Accounts, posts, comments and votes are not stored on a server. They are held in your own
        browser, they are visible only to you, and clearing your browser data deletes them. Do not
        put anything here you would be unhappy to lose, and do not reuse a password you use
        elsewhere — the sign-in form does not check one.
      </p>

      <h2>What we collect</h2>
      <p>
        Your name, username, email address and the department, year and semester you are filed
        under. We ask for those so that material can be filed against a course and so other students
        can tell who wrote a post. Nothing is sold and nothing is shared with advertisers.
      </p>

      <h2>What you upload</h2>
      <p>
        Upload material you have the right to share: your own notes, question papers, and documents
        your department has given out. Do not upload copyrighted textbooks or anything marked
        confidential. Material that breaks this is removed without notice, and repeated uploads cost
        you posting access.
      </p>

      <h2>What you write</h2>
      <p>
        You keep ownership of your posts and comments. By posting you allow other Documan users to
        read them. Moderators can close a thread or remove a post that is abusive, off-topic or
        wrong in a way that would cost someone marks.
      </p>

      <h2>Deleting your account</h2>
      <p>
        Ask an admin. Your account and its posts are removed. Comments you left on other people's
        posts stay, because removing them would break threads other students are reading.
      </p>

      <h2>Getting in touch</h2>
      <p>
        Documan is run by students. If something here is wrong or you want your material taken down,
        contact a maintainer and it will be dealt with.
      </p>
    </section>
  `,
  styles: `
    .terms {
      padding-block: var(--s6);
    }

    /* Type scale is set here rather than on .prose: this page is a stack of
       short sections, not one running body, so it needs headings between the
       paragraphs and a measure that applies to each. */
    .terms h2 {
      font-size: 1.25rem;
      margin-top: var(--s6);
      margin-bottom: var(--s3);
    }

    .terms h2:first-child {
      margin-top: 0;
    }

    .terms p {
      max-width: 34rem;
      line-height: 1.7;
    }
  `,
})
export class Terms {}
