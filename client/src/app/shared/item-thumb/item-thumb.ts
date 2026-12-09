import { Component, computed, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ItemService } from '../../core/item.service';
import { categoryIcon } from '../../core/labels';
import { Category } from '../../core/models';

// Small square item picture for lists: the cover photo, or the category icon.
@Component({
  selector: 'app-item-thumb',
  imports: [MatIconModule],
  template: `
    <span [class]="'item-thumb cat-' + category()" [style.--thumb-size.px]="size()">
      @if (src(); as s) { <img [src]="s" alt="" loading="lazy" /> } @else { <mat-icon aria-hidden="true">{{ icon() }}</mat-icon> }
    </span>
  `,
})
export class ItemThumb {
  private readonly items = inject(ItemService);
  readonly photoUrl = input<string | null | undefined>(null);
  readonly category = input<Category>('other');
  readonly size = input(56);

  protected readonly src = computed(() => this.items.photoSrc(this.photoUrl()));
  protected readonly icon = computed(() => categoryIcon(this.category()));
}
