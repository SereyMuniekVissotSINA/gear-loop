import { DatePipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { errorMessage, isNotFound } from '../../core/api-errors';
import { AuthService } from '../../core/auth.service';
import { daysInclusive, fromApiDate, startOfToday } from '../../core/dates';
import { STATUS_LABELS } from '../../core/labels';
import { BorrowRequest, ChatMessage } from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { RequestAction, RequestService } from '../../core/request.service';
import { UnreadService } from '../../core/unread.service';
import { Avatar } from '../../shared/avatar/avatar';
import { ItemThumb } from '../../shared/item-thumb/item-thumb';
import { PageState } from '../../shared/page-state/page-state';
import { StatusChip } from '../../shared/status-chip/status-chip';

const MESSAGE_POLL_MS = 4_000;
const REQUEST_POLL_EVERY = 5; // refresh the request itself (status) every 5th message check
export const MAX_MESSAGE = 1000;

// One borrow request: details, contact information once approved, status actions,
// and a chat between the owner and the borrower that checks for new messages every few seconds.
@Component({
  selector: 'app-request-detail-page',
  imports: [DatePipe, RouterLink, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressSpinnerModule,
    Avatar, ItemThumb, PageState, StatusChip],
  templateUrl: './request-detail-page.html',
})
export class RequestDetailPage {
  readonly id = input.required<string>();

  private readonly requestsApi = inject(RequestService);
  private readonly notify = inject(NotifyService);
  private readonly unread = inject(UnreadService);
  protected readonly me = inject(AuthService).user;
  protected readonly max = MAX_MESSAGE;

  protected readonly state = signal<'loading' | 'ready' | 'error' | 'missing'>('loading');
  protected readonly error = signal('');
  protected readonly request = signal<BorrowRequest | null>(null);
  protected readonly role = signal<'owner' | 'borrower'>('borrower');
  protected readonly messages = signal<ChatMessage[]>([]);
  protected readonly draft = signal('');
  protected readonly sending = signal(false);
  protected readonly sendError = signal('');
  protected readonly working = signal(false);

  private readonly thread = viewChild<ElementRef<HTMLElement>>('thread');
  private readonly composer = viewChild<ElementRef<HTMLTextAreaElement>>('composer');
  private timer: ReturnType<typeof setInterval> | null = null;
  private polls = 0;
  private polling = false;

  /** The other person in this request. */
  protected readonly other = computed(() => {
    const r = this.request();
    if (!r) return null;
    return this.role() === 'owner' ? r.borrowerId : r.ownerId;
  });

  protected readonly daysOverdue = computed(() => {
    const r = this.request();
    if (!r?.isOverdue) return 0;
    return daysInclusive(fromApiDate(r.endDate), startOfToday()) - 1;
  });

  protected readonly mailto = computed(() => {
    const r = this.request();
    const other = this.other();
    if (!r || !other?.email) return null;
    const item = r.itemId?.name ?? 'your GearLoop item';
    const subject = r.isOverdue ? `GearLoop: ${item} is overdue` : `GearLoop: ${item}`;
    return `mailto:${other.email}?subject=${encodeURIComponent(subject)}`;
  });

  constructor() {
    // Load whenever the id in the URL changes.
    effect(() => {
      const id = this.id();
      untracked(() => this.load(id));
    });
    inject(DestroyRef).onDestroy(() => this.stopPolling());
  }

  protected load(id = this.id()): void {
    this.stopPolling();
    this.state.set('loading');
    this.requestsApi.get(id).subscribe({
      next: ({ request, role }) => {
        this.request.set(request);
        this.role.set(role);
        this.requestsApi.messages(id).subscribe({
          next: (messages) => {
            this.messages.set(messages);
            this.state.set('ready');
            this.unread.refresh();
            this.scrollToEnd();
            this.startPolling();
          },
          error: (err) => this.fail(err),
        });
      },
      error: (err) => this.fail(err),
    });
  }

  protected isMine(m: ChatMessage): boolean {
    return m.senderId === this.me()?._id;
  }

  protected onDraft(event: Event): void {
    this.draft.set((event.target as HTMLTextAreaElement).value);
  }

  // Enter sends; Shift+Enter adds a new line.
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.send();
    }
  }

  protected send(): void {
    const body = this.draft().trim();
    if (!body || this.sending()) return;
    if (body.length > MAX_MESSAGE) {
      this.sendError.set(`Messages must be ${MAX_MESSAGE} characters or fewer.`);
      return;
    }
    this.sending.set(true);
    this.sendError.set('');
    this.requestsApi.sendMessage(this.id(), body).subscribe({
      next: (message) => {
        this.sending.set(false);
        this.draft.set('');
        const box = this.composer()?.nativeElement;
        if (box) {
          box.value = ''; // also when Enter came before the screen re-rendered the typed text
          box.focus();
        }
        this.addMessages([message]);
      },
      error: (err) => {
        this.sending.set(false);
        this.sendError.set(errorMessage(err));
      },
    });
  }

  protected focusComposer(): void {
    const el = this.composer()?.nativeElement;
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el?.focus();
  }

  protected actions(): RequestAction[] {
    const r = this.request();
    return r ? this.requestsApi.actionsFor(r, this.me()?._id) : [];
  }

  protected act(action: RequestAction): void {
    this.working.set(true);
    this.requestsApi.updateStatus(this.id(), action.status).subscribe({
      next: ({ request, autoDeclined }) => {
        this.working.set(false);
        this.request.set(request);
        const extra = autoDeclined ? ` ${autoDeclined} overlapping request${autoDeclined === 1 ? ' was' : 's were'} declined.` : '';
        this.notify.success(`Marked ${STATUS_LABELS[request.status].toLowerCase()}.${extra}`);
      },
      error: (err) => {
        this.working.set(false);
        this.notify.error(errorMessage(err));
        this.refreshRequest();
      },
    });
  }

  private fail(err: unknown): void {
    if (isNotFound(err)) {
      this.state.set('missing');
    } else {
      this.error.set(errorMessage(err));
      this.state.set('error');
    }
  }

  private addMessages(incoming: ChatMessage[]): void {
    if (!incoming.length) return;
    const known = new Set(this.messages().map((m) => m._id));
    const fresh = incoming.filter((m) => !known.has(m._id));
    if (!fresh.length) return;
    this.messages.update((list) => [...list, ...fresh].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
    this.scrollToEnd();
  }

  private startPolling(): void {
    this.timer = setInterval(() => this.poll(), MESSAGE_POLL_MS);
  }

  private stopPolling(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private poll(): void {
    if (document.hidden || this.polling) return;
    this.polling = true;
    const last = this.messages().at(-1)?.createdAt;
    this.requestsApi.messages(this.id(), last).subscribe({
      next: (messages) => {
        this.polling = false;
        this.addMessages(messages);
        if (messages.length) this.unread.refresh();
      },
      error: () => { this.polling = false; },
    });
    this.polls += 1;
    if (this.polls % REQUEST_POLL_EVERY === 0) this.refreshRequest();
  }

  // Picks up status changes made by the other person (e.g. the owner approving).
  private refreshRequest(): void {
    this.requestsApi.get(this.id()).subscribe({
      next: ({ request }) => this.request.set(request),
      error: () => { /* the next check will try again */ },
    });
  }

  private scrollToEnd(): void {
    setTimeout(() => {
      const el = this.thread()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }
}
