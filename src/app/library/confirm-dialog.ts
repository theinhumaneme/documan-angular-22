import { Component, ElementRef, computed, effect, input, output, viewChild } from '@angular/core';

/**
 * Asks before something that cannot be undone.
 *
 * Only for those. The library confirms in place everywhere else — the blog and
 * the consoles ask their question in the row they will act on, so the row stays
 * visible while the decision is made — and that is the right shape for an action
 * you could simply redo. Deleting is not one: the file leaves the bucket with
 * the row, the bucket has no versioning, and the question was previously the
 * smallest thing in a row that also held four buttons and a filename.
 *
 * The rule is therefore "if it cannot be undone, it interrupts you", which is
 * why renaming is still inline. A dialog on every action would be the same
 * mistake in the other direction.
 *
 * Built on the native `<dialog>`. `showModal()` gives the focus trap, the
 * backdrop, Escape-to-close and top-layer stacking that a div would need
 * scripting to imitate — and gets the accessibility right by construction
 * rather than by a list of aria attributes that has to stay true.
 */
@Component({
  selector: 'app-confirm-dialog',
  template: `
    <dialog #dialog class="confirm-dialog" (close)="dismissed.emit()" (click)="onBackdrop($event)">
      <!-- One element inside the dialog, so a click landing on the dialog box
           itself is a backdrop click and a click on this is not. -->
      <div class="confirm-dialog__panel">
        <h2 class="confirm-dialog__title">{{ title() }}</h2>
        <p class="confirm-dialog__body">{{ detail() }}</p>
        <p class="confirm-dialog__warning">This cannot be undone.</p>
        <div class="confirm-dialog__actions">
          <button type="button" class="confirm-dialog__cancel" (click)="close()">Cancel</button>
          <button #confirm type="button" class="confirm-dialog__go" (click)="confirmed.emit()">
            {{ confirmLabel() }}
          </button>
        </div>
      </div>
    </dialog>
  `,
  styleUrl: './confirm-dialog.css',
})
export class ConfirmDialog {
  readonly open = input(false);
  readonly title = input('Are you sure?');
  readonly detail = input('');
  readonly confirmLabel = input('Delete');

  readonly confirmed = output<void>();
  readonly dismissed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly confirm = viewChild<ElementRef<HTMLButtonElement>>('confirm');

  /**
   * Focus lands on Cancel, not on the destructive button.
   *
   * A dialog that opens with Delete focused turns a stray Return — the one that
   * may well have opened it — into a confirmed deletion. The safe choice is the
   * one under the cursor and under the keyboard.
   */
  private readonly sync = effect(() => {
    const element = this.dialog().nativeElement;
    if (this.open()) {
      if (!element.open) {
        element.showModal();
        (element.querySelector('.confirm-dialog__cancel') as HTMLElement | null)?.focus();
      }
    } else if (element.open) {
      element.close();
    }
  });

  /** Present so the template can reference it; the real work is in `sync`. */
  protected readonly label = computed(() => this.confirmLabel());

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  /**
   * A click on the dialog element itself is the backdrop: the panel inside
   * covers the whole content box, so anything landing on the dialog missed it.
   */
  protected onBackdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) {
      this.close();
    }
  }
}
