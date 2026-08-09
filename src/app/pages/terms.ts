import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * Terms and conditions, and the privacy policy.
 *
 * Carried over word for word from the Flask application's
 * `terms_and_conditions.html`. This is the text people have already agreed to,
 * so it is not the place to improve the wording: a policy that changes when the
 * front end is rewritten is a policy nobody has actually accepted.
 *
 * Only three things differ from the original, all of them mechanical:
 * `url_for('main.announcements')` becomes a `routerLink`, the Jinja layout
 * wrapper becomes this component's own head band, and the two section wrappers
 * keep their ids so the in-page links between them still resolve.
 *
 * The external links — the old website, the Telegram bot, the Google Analytics
 * opt-out — are left exactly as they were, pointing where they pointed. Whether
 * they should be updated is a question for whoever owns the policy, not
 * something to change in passing while porting it.
 */
@Component({
  selector: 'app-terms',
  imports: [RouterLink],
  template: `
    <section class="head-band">
      <div class="wrap">
        <span class="label head-band__eyebrow">Privacy and terms</span>
        <h1 class="head-band__title">Terms and Conditions</h1>
      </div>
    </section>

    <section class="wrap terms">
      <div class="terms-conditions tc-pp" id="TermsConditions">
        <p>
          The following terminology applies to these
          <a href="#TermsConditions">Terms and Conditions</a>,
          <a href="#PrivacyPolicy">Privacy Statement</a> and Disclaimer Notice and all Agreements:
          "User", "You" and "Your" refers to you, the person log on this website and compliant to
          the Documan's terms and conditions. "Documan", "Ourselves", "We", "Our" and "Us", refers
          to Documan. "Party", "Parties", or "Us", refers to both the User and ourselves. Any use of
          the above terminology or other words in the singular, plural, capitalization and/or he/she
          or they, are taken as interchangeable and therefore as referring to same.
        </p>

        <h2><strong>Terms and Conditions</strong></h2>

        <p>Welcome to Documan!</p>

        <p>
          These terms and conditions outline the rules and regulations for the use of Documan's
          Website or Telegram Bot located at
          <a href="https://documan.kalyanmudumby.me">https://documan.kalyanmudumby.me</a> (Website)
          <a href="https://t.me/theinhumaneme_bot">https://t.me/theinhumaneme_bot</a> (Telegram Bot)
        </p>

        <p>
          By accessing this Website/Telegram Bot you accept these terms and conditions. Do not
          continue to use Documan if you do not agree to take all of the terms and conditions stated
          on this page.
        </p>

        <p>
          We do not ensure that the information on this Website/Telegram Bot is correct, we do not
          warrant its completeness or accuracy; nor do we promise to ensure that this
          Website/Telegram Bot remains available or that the material on this Website/Telegram Bot
          is kept up to date.
        </p>

        <p>
          <strong>We do not own any material present on this Website/Telegram Bot</strong>, this
          Website/Telegram Bot is only a place where Documents are readily available and those that
          have already been in circulation in messaging platforms and student groups.
        </p>

        <p>
          If you wish to use the material from Documan Website/Telegram Bot it is so at your
          interest and risk, any issues/ problems / Academia / Academic related issues arising from
          this Website/Telegram Bot, Documan shall not be held responsible.
        </p>

        <p><strong>You agree that you will not: </strong></p>
        <ul>
          <li>Copy, modify, create any derivative work of Documan</li>
          <li>
            Reverse assemble, decompile, reverse engineer or otherwise attempt to derive source code
            (or the underlying ideas, algorithms, structure or organization) of Documan
          </li>
        </ul>

        <p>This Agreement shall begin on the date hereof</p>

        <p>
          Parts of this Website offer an opportunity for users to post and exchange opinions and
          information in certain areas of the Website. Documan does not filter, edit, publish or
          review Comments/Posts prior to their presence on the Website. Comments/Posts do not
          reflect the views and opinions of Documan,its agents and/or affiliates. Comments/Posts
          reflect the views and opinions of the person who post their views and opinions. To the
          extent permitted by applicable laws, Documan shall not be liable for the Comments/Posts or
          for any liability, damages or expenses caused and/or suffered as a result of any use of
          and/or posting of and/or appearance of the Comments/Posts on this Website.
        </p>

        <p>
          Documan reserves the right to monitor all Comments/Posts and to remove any Comments/Posts
          which can be considered inappropriate, offensive or causes breach of these Terms and
          Conditions.
        </p>

        <p>You warrant and represent that:</p>

        <ul>
          <li>
            You are entitled to post the Comments/Posts on our Website and have all necessary
            licenses and consents to do so;
          </li>
          <li>
            The Comments/Posts do not invade any intellectual property right, including without
            limitation copyright, patent or trademark of any third party;
          </li>
          <li>
            The Comments/Posts do not contain any defamatory, libelous, offensive, indecent or
            otherwise unlawful material which is an invasion of privacy
          </li>
          <li>
            The Comments/Posts will not be used to solicit or promote business or custom or present
            commercial activities or unlawful activity.
          </li>
        </ul>

        <p>
          You hereby grant Documan a non-exclusive license to use, reproduce, edit and authorize
          others to use, reproduce and edit any of your Comments/Posts in any and all forms, formats
          or media.
        </p>

        <p>
          Without prior approval and written permission, you may not create frames around our
          Webpages that alter in any way the visual presentation or appearance of our Website.
        </p>

        <p>
          <strong>
            We reserve the right to change or modify any of the Terms and Conditions contained in
            the Terms or any policy or guideline of the Sites, at any time and in our sole
            discretion</strong
          >.Any changes or modification will be effective immediately upon posting of the revisions
          on the Sites,You will be informed of the changes or modifications through the
          <a routerLink="/announcements">Announcements</a> Page of the Website,Your continued use of
          the Website/Telegram Bot following the posting of changes or modifications will confirm
          your acceptance of such changes or modifications.
        </p>

        <h3><strong>Your Privacy</strong></h3>

        <p>Please read <a href="#PrivacyPolicy">Privacy Policy</a></p>
      </div>

      <div class="privacy-policy tc-pp" id="PrivacyPolicy">
        <h2><strong>Privacy Policy</strong></h2>

        <p>
          By using our Website/Telegram Bot, you hereby consent to our Privacy Policy and agree to
          its terms.
        </p>

        <p>
          The personal information that you are asked to provide, and the reasons why you are asked
          to provide it, will be made clear to you at the point we ask you to provide your personal
          information.
        </p>

        <h3><strong>Information We Collect</strong></h3>

        <p>
          When you register for an Account, we may ask for your contact information, including items
          such as name and email (Website)
        </p>

        <p>
          To help us better understand your use of Documan (Website), we may use third-party web
          analytics on Documan, such as Google Analytics.To prevent Google Analytics from collecting
          or using your information, you may install the
          <a
            href="https://chrome.google.com/webstore/detail/google-analytics-opt-out/fllaojicojecljbmefodhfapmkghcbnh?hl=en-GB"
            >Google Analytics Opt-Out Browser add-on.</a
          >
        </p>

        <p>
          If you contact us directly, we may receive additional information about you such as your
          name, email address, phone number, the contents of the message and/or attachments you may
          send us, and any other information you may choose to provide.
        </p>

        <h3><strong>How we use your Information</strong></h3>

        <p>We use the information we collect in various ways, including to:</p>

        <ul>
          <li>Provide, operate, and maintain our Website/Telegram Bot</li>
          <li>Improve, personalize, and expand our Website/Telegram Bot</li>
          <li>Develop new products, services, features, and functionality</li>
          <li>
            Communicate with you,to provide you with updates and other information relating to the
            Website/Telegram Bot, and for marketing and promotional purposes
          </li>
          <li>Send you emails (Website)</li>
        </ul>

        <p>
          <strong
            >We will not rent or sell your information to third parties outside Documan without your
            consent</strong
          >
        </p>

        <p>
          Any User Content that you voluntarily disclose for posting to the Service becomes
          available to the public and cannot be removed, except by Documan in its sole discretion.
          Once posted on Documan, User Content may not be removable from public view, as copies may
          remain viewable in cached and archived pages of the Service, on other sites that have
          republished us, or if other Users have copied or saved that information. If you do not
          wish your User Content to be available to the public, please don’t post it on Documan.
        </p>

        <p>
          Whenever you want to delete your account, you can reach out to us and request to delete
          your account. We will delete the account and as soon as it is done all the information
          related to your account like logs, account information etc will be deleted immediately
          from Documan.
        </p>

        <p>
          <strong
            >We reserve the right to change or modify any of the Policy contained in the Privacy
            Policy, at any time and in our sole discretion</strong
          >. Any changes or modification will be effective immediately upon posting of the revisions
          on the Sites,You will be informed of the changes or modifications through the
          <a routerLink="/announcements">Announcements</a> Page of the Website,Your continued use of
          the Website/Telegram Bot following the posting of changes or modifications will confirm
          your acceptance of such changes or modifications.
        </p>
      </div>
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

    .terms h3 {
      font-size: 1.05rem;
      margin-top: var(--s5);
      margin-bottom: var(--s2);
    }

    .tc-pp > :first-child {
      margin-top: 0;
    }

    /* The app's reset strips paragraph margins, which suited the previous
       version of this page: it was one paragraph per heading, so the headings
       did the spacing. This is a legal document that runs several paragraphs
       between headings, and without a margin they close up into a single block
       nobody will read. */
    .terms p,
    .terms li {
      max-width: 34rem;
      line-height: 1.7;
    }

    .terms p {
      margin-bottom: var(--s3);
    }

    .terms ul {
      max-width: 34rem;
      margin-bottom: var(--s3);
      padding-left: var(--s4);
      list-style: disc;
    }

    .terms li {
      margin-bottom: var(--s2);
    }
  `,
})
export class Terms {}
