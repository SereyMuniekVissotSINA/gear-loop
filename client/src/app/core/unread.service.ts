import { DestroyRef, Injectable, effect, inject, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { RequestService } from './request.service';

const POLL_MS = 30_000;

// Total unread chat messages, shown as a badge in the menu. Checked every 30 seconds
// while someone is logged in and the tab is visible, and right after reading a chat.
@Injectable({ providedIn: 'root' })
export class UnreadService {
  private readonly requests = inject(RequestService);
  private readonly auth = inject(AuthService);
  readonly count = signal(0);
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    effect(() => {
      if (this.auth.isLoggedIn()) this.start();
      else this.stop();
    });
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  refresh(): void {
    if (!this.auth.isLoggedIn()) return;
    this.requests.unreadCount().subscribe({
      next: (n) => this.count.set(n),
      error: () => { /* keep the last value; the next check will try again */ },
    });
  }

  private start(): void {
    if (this.timer) return;
    this.refresh();
    this.timer = setInterval(() => {
      if (!document.hidden) this.refresh();
    }, POLL_MS);
  }

  private stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.count.set(0);
  }
}
