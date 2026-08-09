import { Component, ElementRef, effect, input, output, viewChild } from '@angular/core';

/**
 * Asks before something that cannot be undone.
 *
 * The rule is "if it cannot be undone, it interrupts you", and it holds across
 * the whole app: deleting a file, a folder, a subject, a post, a comment or an
 * account all come through here. Renaming and closing a thread do not — they
 * can be redone, so they stay inline.
 *
 * One pattern rather than two. Destructive actions used to confirm in the row
 * in the blog and the consoles and in a dialog in the library, which meant the
 * weight of the question depended on which screen you were on rather than on
 * what you were about to destroy. An in-row confirm is also answerable by
 * reflex: the second click lands where the first one already was.
 *
 * Built on the native `<dialog>`. `showModal()` gives the focus trap, the
 * backdrop, Escape-to-close and top-layer stacking that a div would need
 * scripting to imitate — and gets the accessibility right by construction
 * rather than by a list of aria attributes that has to stay true.
 *
 * Render it unconditionally and drive it with `open`. Putting it behind an
 * `@if` and passing `[open]="true"` looks equivalent and is not: `open` then
 * never changes, so the effect below runs once and the dialog can only ever be
 * shown at creation. Cancel, then ask again, and nothing happens — the element
 * is still there, closed, with no input transition left to reopen it.
 */
@Component({
  selector: 'app-confirm-dialog',
  template: `
    <!-- The cancel event is Escape. Prevented so that closing goes through the
         one path above, not the browser closing the element behind our back. -->
    <dialog
      #dialog
      class="confirm-dialog"
      (cancel)="$event.preventDefault(); close()"
      (click)="onBackdrop($event)"
    >
      <!-- One element inside the dialog, so a click landing on the dialog box
           itself is a backdrop click and a click on this is not. -->
      <div class="confirm-dialog__panel">
        <h2 class="confirm-dialog__title">{{ title() }}</h2>
        <p class="confirm-dialog__body">{{ detail() }}</p>
        <p class="confirm-dialog__warning">This cannot be undone.</p>
        <div class="confirm-dialog__actions">
          <button type="button" class="confirm-dialog__cancel" (click)="close()">Cancel</button>
          <button type="button" class="confirm-dialog__go" (click)="confirmed.emit()">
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

  /**
   * Cancel, the backdrop and Escape all mean the same thing, so all three say
   * it the same way: tell the caller, and let the resulting `open` change close
   * the element. Closing here and relying on the native `close` event to inform
   * the caller would make the caller's state depend on a DOM event that only
   * fires when the element happens to be open.
   */
  protected close(): void {
    this.dismissed.emit();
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
