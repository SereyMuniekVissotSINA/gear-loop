import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { ItemService } from '../../core/item.service';
import { categoryIcon, categoryLabel } from '../../core/labels';
import { Item } from '../../core/models';
import { Avatar } from '../avatar/avatar';

// Reusable gear card for Browse and My Gear. Buttons are projected in by the page.
// Styles live in styles.scss (.gear-card) so every page shares the same look.
@Component({
  selector: 'app-item-card',
  imports: [MatIconModule, RouterLink, DatePipe, Avatar],
  template: `
    <article class="gear-card">
      <a class="gear-media" [class]="'gear-media cat-' + item().category" [routerLink]="['/items', item()._id]" tabindex="-1" aria-hidden="true">
        @if (photo(); as src) {
          <img [src]="src" alt="" loading="lazy" />
        } @else {
          <mat-icon class="gear-media-icon">{{ icon() }}</mat-icon>
        }
        <span class="gear-badge">
          @if (!item().isAvailable) {
            <span class="pill pill-muted">Not lending</span>
          } @else if (item().onLoanUntil) {
            @if (item().isOverdue) {
              <span class="pill pill-danger">Overdue</span>
            } @else {
              <span class="pill pill-warn">On loan · back {{ item().onLoanUntil | date: 'MMM d' : 'UTC' }}</span>
            }
          } @else {
            <span class="pill pill-ok">Available</span>
          }
        </span>
        @if (item().photos.length > 1) {
          <span class="gear-photo-count"><mat-icon>photo_library</mat-icon>{{ item().photos.length }}</span>
        }
      </a>
      <div class="gear-body">
        <span class="gear-category"><mat-icon aria-hidden="true">{{ icon() }}</mat-icon>{{ category() }}</span>
        <h3 class="gear-title"><a [routerLink]="['/items', item()._id]">{{ item().name }}</a></h3>
        <div class="gear-owner">
          <app-avatar [name]="item().ownerId.name" [size]="24" />
          <span>{{ item().ownerId.name }}@if (item().ownerId.residence) {<span class="muted"> · {{ item().ownerId.residence }}</span>}</span>
        </div>
        <div class="gear-footer">
          <span class="gear-meta"><mat-icon aria-hidden="true">schedule</mat-icon>Up to {{ item().maxLoanDays }} day{{ item().maxLoanDays === 1 ? '' : 's' }}</span>
          <span class="spacer"></span>
          <ng-content />
        </div>
      </div>
    </article>
  `,
})
export class ItemCard {
  private readonly items = inject(ItemService);
  readonly item = input.required<Item>();

  protected readonly photo = computed(() => this.items.photoSrc(this.item().photoUrl));
  protected readonly icon = computed(() => categoryIcon(this.item().category));
  protected readonly category = computed(() => categoryLabel(this.item().category));
}
