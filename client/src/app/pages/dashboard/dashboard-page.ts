import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { errorMessage } from '../../core/api-errors';
import { AuthService } from '../../core/auth.service';
import { DashboardService } from '../../core/dashboard.service';
import { STATUS_LABELS } from '../../core/labels';
import { BorrowRequest, Dashboard } from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { RequestAction, RequestService } from '../../core/request.service';
import { PageState } from '../../shared/page-state/page-state';
import { StatusChip } from '../../shared/status-chip/status-chip';
import { ItemThumb } from '../../shared/item-thumb/item-thumb';
import { Avatar } from '../../shared/avatar/avatar';

@Component({
  selector: 'app-dashboard-page',
  imports: [RouterLink, DatePipe, MatCardModule, MatButtonModule, MatIconModule, PageState, StatusChip, ItemThumb, Avatar],
  templateUrl: './dashboard-page.html',
})
export class DashboardPage implements OnInit {
  private readonly dashboardApi = inject(DashboardService);
  private readonly requestsApi = inject(RequestService);
  private readonly notify = inject(NotifyService);
  protected readonly me = inject(AuthService).user;

  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly error = signal('');
  protected readonly data = signal<Dashboard | null>(null);
  protected readonly working = signal<string | null>(null);
  protected firstName(): string {
    return this.me()?.name.split(' ')[0] ?? '';
  }

  ngOnInit(): void {
    this.load();
  }

  protected load(showSpinner = true): void {
    if (showSpinner) this.state.set('loading');
    this.dashboardApi.get().subscribe({
      next: (data) => {
        this.data.set(data);
        this.state.set('ready');
      },
      error: (err) => {
        this.error.set(errorMessage(err));
        this.state.set('error');
      },
    });
  }

  protected actions(r: BorrowRequest): RequestAction[] {
    return this.requestsApi.actionsFor(r, this.me()?._id);
  }

  protected act(r: BorrowRequest, action: RequestAction): void {
    this.working.set(r._id);
    this.requestsApi.updateStatus(r._id, action.status).subscribe({
      next: ({ request, autoDeclined }) => {
        this.working.set(null);
        const extra = autoDeclined ? ` ${autoDeclined} overlapping request${autoDeclined === 1 ? ' was' : 's were'} declined.` : '';
        this.notify.success(`${request.itemId?.name ?? 'Request'}: ${STATUS_LABELS[request.status].toLowerCase()}.${extra}`);
        this.load(false); // refresh counts and lists without flashing the spinner
      },
      error: (err) => {
        this.working.set(null);
        this.notify.error(errorMessage(err));
        this.load(false);
      },
    });
  }
}
