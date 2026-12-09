import { Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

// Split layout for the log-in and sign-up pages: brand panel + the form projected in.
@Component({
  selector: 'app-auth-layout',
  imports: [MatIconModule],
  template: `
    <div class="auth-split">
      <aside class="auth-brand" aria-hidden="true">
        <span class="brand-mark brand-mark-lg"><mat-icon>autorenew</mat-icon></span>
        <h2>Borrow it. Lend it.<br />Bring it back.</h2>
        <ul>
          <li><mat-icon>search</mat-icon>Find gear from students down the hall</li>
          <li><mat-icon>event_available</mat-icon>Request exact dates, get a yes or no</li>
          <li><mat-icon>notifications_active</mat-icon>Track every loan and what's overdue</li>
        </ul>
      </aside>
      <div class="auth-form-side">
        <div class="auth-card">
          <ng-content />
        </div>
      </div>
    </div>
  `,
})
export class AuthLayout {}
