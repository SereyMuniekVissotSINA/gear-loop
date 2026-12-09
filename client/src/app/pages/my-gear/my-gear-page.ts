import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { RouterLink } from '@angular/router';
import { errorMessage } from '../../core/api-errors';
import { ItemService } from '../../core/item.service';
import { Item } from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { ConfirmData, ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog';
import { ItemCard } from '../../shared/item-card/item-card';
import { PageState } from '../../shared/page-state/page-state';

@Component({
  selector: 'app-my-gear-page',
  imports: [RouterLink, MatButtonModule, MatIconModule, MatTooltipModule, ItemCard, PageState],
  template: `
    <section class="page">
      <header class="page-head">
        <div class="page-title">
          <h1>My Gear</h1>
          <p class="subtitle">Everything you've listed for others to borrow.</p>
        </div>
        <a mat-flat-button routerLink="/items/new"><mat-icon>add</mat-icon>List an item</a>
      </header>

      @switch (state()) {
        @case ('loading') { <app-page-state kind="loading" message="Loading your gear…" /> }
        @case ('error') { <app-page-state kind="error" [message]="error()" (retry)="load()" /> }
        @default {
          @if (items().length === 0) {
            <app-page-state kind="empty" message="You haven't listed anything yet. Got a tent, a drill or a calculator you rarely use?">
              <a mat-flat-button routerLink="/items/new">List your first item</a>
            </app-page-state>
          } @else {
            <div class="grid">
              @for (item of items(); track item._id) {
                <app-item-card [item]="item">
                  @if (item.pendingRequests) {
                    <a mat-button routerLink="/requests" class="pending-link">{{ item.pendingRequests }} pending</a>
                  }
                  <a mat-icon-button [routerLink]="['/items', item._id, 'edit']" [attr.aria-label]="'Edit ' + item.name" matTooltip="Edit">
                    <mat-icon>edit</mat-icon>
                  </a>
                  <button mat-icon-button type="button" class="danger-text" [disabled]="deleting() === item._id"
                          (click)="confirmDelete(item)" [attr.aria-label]="'Delete ' + item.name" matTooltip="Delete">
                    <mat-icon>delete</mat-icon>
                  </button>
                </app-item-card>
              }
            </div>
          }
        }
      }
    </section>
  `,
})
export class MyGearPage implements OnInit {
  private readonly itemsApi = inject(ItemService);
  private readonly notify = inject(NotifyService);
  private readonly dialog = inject(MatDialog);

  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly error = signal('');
  protected readonly items = signal<Item[]>([]);
  protected readonly deleting = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.state.set('loading');
    this.itemsApi.mine().subscribe({
      next: (items) => {
        this.items.set(items);
        this.state.set('ready');
      },
      error: (err) => {
        this.error.set(errorMessage(err));
        this.state.set('error');
      },
    });
  }

  protected confirmDelete(item: Item): void {
    const data: ConfirmData = {
      title: 'Delete this listing?',
      message: `"${item.name}" and its past requests will be removed. This can't be undone.`,
      confirmLabel: 'Delete',
    };
    this.dialog.open(ConfirmDialog, { data }).afterClosed().subscribe((ok) => {
      if (!ok) return;
      this.deleting.set(item._id);
      this.itemsApi.delete(item._id).subscribe({
        next: () => {
          this.items.update((list) => list.filter((i) => i._id !== item._id));
          this.deleting.set(null);
          this.notify.success(`Deleted "${item.name}".`);
        },
        error: (err) => {
          this.deleting.set(null);
          this.notify.error(errorMessage(err));
        },
      });
    });
  }
}
