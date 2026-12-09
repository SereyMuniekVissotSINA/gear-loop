import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { errorMessage } from '../../core/api-errors';
import { AuthService } from '../../core/auth.service';
import { STATUS_LABELS } from '../../core/labels';
import { BorrowRequest, RequestStatus } from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { RequestAction, RequestService } from '../../core/request.service';
import { PageState } from '../../shared/page-state/page-state';
import { StatusChip } from '../../shared/status-chip/status-chip';
import { ItemThumb } from '../../shared/item-thumb/item-thumb';
import { Avatar } from '../../shared/avatar/avatar';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-requests-page',
  imports: [FormsModule, RouterLink, DatePipe, MatButtonModule, MatButtonToggleModule, MatFormFieldModule, MatSelectModule, PageState, StatusChip, ItemThumb, Avatar, MatIconModule],
  templateUrl: './requests-page.html',
})
export class RequestsPage implements OnInit {
  private readonly requestsApi = inject(RequestService);
  private readonly notify = inject(NotifyService);
  protected readonly me = inject(AuthService).user;

  protected readonly role = signal<'received' | 'sent'>('received');
  protected readonly status = signal<RequestStatus | ''>('');
  protected readonly statuses = Object.entries(STATUS_LABELS) as [RequestStatus, string][];
  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly error = signal('');
  protected readonly requests = signal<BorrowRequest[]>([]);
  protected readonly working = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  protected setRole(role: 'received' | 'sent'): void {
    this.role.set(role);
    this.load();
  }

  protected setStatus(status: RequestStatus | ''): void {
    this.status.set(status);
    this.load();
  }

  protected load(): void {
    this.state.set('loading');
    this.requestsApi.list(this.role(), this.status()).subscribe({
      next: (list) => {
        this.requests.set(list);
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
        this.notify.success(`Marked ${STATUS_LABELS[request.status].toLowerCase()}.${extra}`);
        if (autoDeclined) this.load();
        else this.requests.update((list) => list.map((x) => (x._id === request._id ? request : x)));
      },
      error: (err) => {
        this.working.set(null);
        this.notify.error(errorMessage(err));
        this.load();
      },
    });
  }

  protected cancel(r: BorrowRequest): void {
    this.working.set(r._id);
    this.requestsApi.cancel(r._id).subscribe({
      next: () => {
        this.working.set(null);
        this.requests.update((list) => list.filter((x) => x._id !== r._id));
        this.notify.success('Request cancelled.');
      },
      error: (err) => {
        this.working.set(null);
        this.notify.error(errorMessage(err));
      },
    });
  }
}
