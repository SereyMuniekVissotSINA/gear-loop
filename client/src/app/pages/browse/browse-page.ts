import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, merge, startWith, switchMap, tap } from 'rxjs';
import { errorMessage } from '../../core/api-errors';
import { AuthService } from '../../core/auth.service';
import { toDateOnly } from '../../core/dates';
import { ItemService } from '../../core/item.service';
import { CATEGORIES } from '../../core/labels';
import { Category, Item, ItemQuery } from '../../core/models';
import { ItemCard } from '../../shared/item-card/item-card';
import { PageState } from '../../shared/page-state/page-state';

@Component({
  selector: 'app-browse-page',
  imports: [
    ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatSelectModule, MatDatepickerModule,
    MatButtonModule, MatChipsModule, MatIconModule, ItemCard, PageState,
  ],
  templateUrl: './browse-page.html',
})
export class BrowsePage {
  private readonly itemsApi = inject(ItemService);
  protected readonly me = inject(AuthService).user;
  protected readonly categories = CATEGORIES;
  protected readonly today = new Date();

  protected readonly filters = inject(FormBuilder).group({
    q: [''],
    category: ['' as Category | ''],
    availableOn: [null as Date | null],
    sort: ['newest' as 'newest' | 'name'],
  });

  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly error = signal('');
  protected readonly items = signal<Item[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly pages = signal(1);

  private readonly reload$ = new Subject<void>();

  constructor() {
    // Clicking the selected category chip again clears it; treat that as "All".
    this.filters.controls.category.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => {
      if (v == null) this.filters.controls.category.setValue('', { emitEvent: false });
    });

    // Filters reload from page 1 after the user pauses typing; reload$ is for paging and retry.
    merge(this.filters.valueChanges.pipe(debounceTime(300), tap(() => this.page.set(1))), this.reload$)
      .pipe(
        startWith(null),
        switchMap(() => {
          this.state.set('loading');
          return this.itemsApi.list(this.query()).pipe(
            catchError((err) => {
              this.error.set(errorMessage(err));
              this.state.set('error');
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((res) => {
        this.items.set(res.items);
        this.total.set(res.total);
        this.pages.set(res.pages);
        this.state.set('ready');
      });
  }

  protected reload(): void {
    this.reload$.next();
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.reload$.next();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected clearFilters(): void {
    this.filters.reset({ q: '', category: '', availableOn: null, sort: 'newest' });
  }

  protected isFiltered(): boolean {
    const { q, category, availableOn } = this.filters.getRawValue();
    return !!(q?.trim() || category || availableOn);
  }

  private query(): ItemQuery {
    const { q, category, availableOn, sort } = this.filters.getRawValue();
    return {
      q: q?.trim() || undefined,
      category: category || undefined,
      availableOn: availableOn ? toDateOnly(availableOn) : undefined,
      sort: sort ?? 'newest',
      page: this.page(),
      limit: 12,
    };
  }
}
