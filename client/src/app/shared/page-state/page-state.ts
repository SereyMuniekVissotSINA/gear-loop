import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

// One component for the loading, empty and error states of every page (styles: .state in styles.scss).
@Component({
  selector: 'app-page-state',
  imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule],
  template: `
    @switch (kind()) {
      @case ('loading') {
        <div class="state" role="status" aria-live="polite">
          <mat-spinner diameter="36" aria-hidden="true" />
          <p>{{ message() || 'Loading…' }}</p>
        </div>
      }
      @case ('error') {
        <div class="state state-error" role="alert">
          <span class="state-icon"><mat-icon aria-hidden="true">cloud_off</mat-icon></span>
          <p>{{ message() || 'Something went wrong.' }}</p>
          @if (retryable()) {
            <button mat-stroked-button type="button" (click)="retry.emit()"><mat-icon>refresh</mat-icon>Try again</button>
          }
        </div>
      }
      @case ('empty') {
        <div class="state" role="status">
          <span class="state-icon"><mat-icon aria-hidden="true">{{ icon() }}</mat-icon></span>
          <p>{{ message() }}</p>
          <ng-content />
        </div>
      }
    }
  `,
})
export class PageState {
  readonly kind = input.required<'loading' | 'error' | 'empty'>();
  readonly message = input('');
  readonly icon = input('inventory_2');
  readonly retryable = input(true);
  readonly retry = output<void>();
}
