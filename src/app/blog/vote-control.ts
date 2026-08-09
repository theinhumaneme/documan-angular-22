import { Component, input, output } from '@angular/core';
import { Vote } from '../api';

/**
 * The vote pair: up, the score, down.
 *
 * Shared by posts and comments, which vote identically and would otherwise
 * hold two copies of the same three-state control.
 *
 * Drawn in ink, never amber. Amber marks the academic address and nothing else,
 * so "you voted this way" is said with a filled ink button instead of colour.
 *
 * `aria-pressed` carries the state rather than the fill alone, so the control
 * reads correctly to a screen reader and to anyone who cannot see the fill.
 * When nobody is signed in the buttons are disabled with a reason attached, not
 * hidden — the score is still worth reading, and a missing control raises the
 * question of where it went.
 */
@Component({
  selector: 'app-vote-control',
  template: `
    <div class="vote" [class.vote--row]="layout() === 'row'">
      <button
        type="button"
        class="vote__button"
        [class.vote__button--on]="mine() === 'up'"
        [disabled]="disabled()"
        [attr.aria-pressed]="mine() === 'up'"
        [attr.aria-label]="'Upvote. Score ' + score() + '.'"
        [attr.title]="disabled() ? disabledReason() : 'Upvote'"
        (click)="cast.emit('up')"
      >
        <i class="pi pi-chevron-up" aria-hidden="true"></i>
      </button>

      <span class="vote__score" [class.vote__score--none]="score() === 0">
        {{ score() > 0 ? '+' : '' }}{{ score() }}
      </span>

      <button
        type="button"
        class="vote__button"
        [class.vote__button--on]="mine() === 'down'"
        [disabled]="disabled()"
        [attr.aria-pressed]="mine() === 'down'"
        [attr.aria-label]="'Downvote. Score ' + score() + '.'"
        [attr.title]="disabled() ? disabledReason() : 'Downvote'"
        (click)="cast.emit('down')"
      >
        <i class="pi pi-chevron-down" aria-hidden="true"></i>
      </button>
    </div>
  `,
  styleUrl: './vote-control.css',
})
export class VoteControl {
  readonly score = input.required<number>();
  readonly mine = input.required<Vote>();
  readonly disabled = input(false);
  readonly disabledReason = input('Sign in to vote');

  /** A post stacks its votes beside the article; a comment sets them inline. */
  readonly layout = input<'stack' | 'row'>('stack');

  readonly cast = output<'up' | 'down'>();
}
