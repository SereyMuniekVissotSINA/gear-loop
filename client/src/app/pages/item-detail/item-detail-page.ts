import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { Router, RouterLink } from '@angular/router';
import { applyServerErrors, errorMessage, isNotFound } from '../../core/api-errors';
import { AuthService } from '../../core/auth.service';
import { daysInclusive, fromApiDate, startOfToday, toDateOnly } from '../../core/dates';
import { ItemService } from '../../core/item.service';
import { categoryIcon, categoryLabel, conditionLabel } from '../../core/labels';
import { Item } from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { RequestService } from '../../core/request.service';
import { ConfirmDialog, ConfirmData } from '../../shared/confirm-dialog/confirm-dialog';
import { PageState } from '../../shared/page-state/page-state';
import { Avatar } from '../../shared/avatar/avatar';
import { PhotoGallery } from '../../shared/photo-gallery/photo-gallery';

@Component({
  selector: 'app-item-detail-page',
  imports: [
    ReactiveFormsModule, RouterLink, DatePipe, MatCardModule, MatButtonModule, MatIconModule, MatFormFieldModule,
    MatInputModule, MatDatepickerModule, MatSlideToggleModule, MatProgressSpinnerModule, PageState, PhotoGallery, Avatar,
  ],
  templateUrl: './item-detail-page.html',
})
export class ItemDetailPage implements OnInit {
  private readonly itemsApi = inject(ItemService);
  private readonly requestsApi = inject(RequestService);
  private readonly notify = inject(NotifyService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly me = inject(AuthService).user;

  /** Route parameter :id (bound by withComponentInputBinding). */
  readonly id = input.required<string>();

  protected readonly state = signal<'loading' | 'ready' | 'notfound' | 'error'>('loading');
  protected readonly error = signal('');
  protected readonly item = signal<Item | null>(null);
  protected readonly busy = signal(false);
  protected readonly sending = signal(false);
  protected readonly sentRequest = signal(false);
  protected readonly requestError = signal('');

  protected readonly isOwner = computed(() => this.item()?.ownerId._id === this.me()?._id);
  protected readonly photoSrcs = computed(() => (this.item()?.photos ?? []).map((p) => this.itemsApi.photoSrc(p.url)!));
  protected readonly icon = computed(() => categoryIcon(this.item()?.category ?? 'other'));
  protected readonly categoryLabel = categoryLabel;
  protected readonly conditionLabel = conditionLabel;
  protected readonly today = startOfToday();

  protected readonly requestForm = inject(FormBuilder).group(
    {
      startDate: [null as Date | null, Validators.required],
      endDate: [null as Date | null, Validators.required],
      message: ['', Validators.maxLength(500)],
    },
    { validators: (g) => this.datesValidator(g) },
  );

  // Greys out days that are already booked in the date picker.
  protected readonly dateFilter = (d: Date | null): boolean => {
    if (!d) return true;
    return !(this.item()?.bookedRanges ?? []).some((r) => d >= fromApiDate(r.startDate) && d <= fromApiDate(r.endDate));
  };

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.state.set('loading');
    this.itemsApi.get(this.id()).subscribe({
      next: (item) => {
        this.item.set(item);
        this.state.set('ready');
        this.requestForm.updateValueAndValidity();
      },
      error: (err) => {
        this.error.set(errorMessage(err));
        this.state.set(isNotFound(err) ? 'notfound' : 'error');
      },
    });
  }

  protected toggleAvailability(isAvailable: boolean): void {
    const item = this.item();
    if (!item) return;
    this.busy.set(true);
    this.itemsApi.setAvailability(item._id, isAvailable).subscribe({
      next: (updated) => {
        this.item.set({ ...item, ...updated });
        this.notify.success(isAvailable ? 'Item is now available to borrow.' : 'Item is hidden from Browse.');
        this.busy.set(false);
      },
      error: (err) => {
        this.notify.error(errorMessage(err));
        this.item.set({ ...item }); // re-render the toggle at its real value
        this.busy.set(false);
      },
    });
  }

  protected confirmDelete(): void {
    const item = this.item();
    if (!item) return;
    const data: ConfirmData = {
      title: 'Delete this listing?',
      message: `"${item.name}" and its past requests will be removed. This can't be undone.`,
      confirmLabel: 'Delete',
    };
    this.dialog.open(ConfirmDialog, { data }).afterClosed().subscribe((ok) => {
      if (!ok) return;
      this.busy.set(true);
      this.itemsApi.delete(item._id).subscribe({
        next: () => {
          this.notify.success(`Deleted "${item.name}".`);
          this.router.navigateByUrl('/my-gear');
        },
        error: (err) => {
          this.notify.error(errorMessage(err));
          this.busy.set(false);
        },
      });
    });
  }

  protected sendRequest(): void {
    const item = this.item();
    if (!item) return;
    if (this.requestForm.invalid) {
      this.requestForm.markAllAsTouched();
      return;
    }
    const { startDate, endDate, message } = this.requestForm.getRawValue();
    this.sending.set(true);
    this.requestError.set('');
    this.requestsApi
      .create({ itemId: item._id, startDate: toDateOnly(startDate!), endDate: toDateOnly(endDate!), message: message?.trim() || '' })
      .subscribe({
        next: () => {
          this.sending.set(false);
          this.sentRequest.set(true);
          this.requestForm.reset();
          this.notify.success(`Request sent to ${item.ownerId.name}.`);
        },
        error: (err) => {
          this.sending.set(false);
          if (!applyServerErrors(this.requestForm, err)) this.requestError.set(errorMessage(err));
        },
      });
  }

  // Group validator: loan length and booked dates. Errors sit on endDate so they show in the form.
  private datesValidator(group: AbstractControl): ValidationErrors | null {
    const start: Date | null = group.get('startDate')?.value;
    const endCtrl = group.get('endDate');
    const end: Date | null = endCtrl?.value;
    const item = this.item?.();
    if (!endCtrl || !start || !end || !item) return null;

    const errors: ValidationErrors = {};
    if (daysInclusive(start, end) > item.maxLoanDays) errors['tooLong'] = item.maxLoanDays;
    const overlaps = (item.bookedRanges ?? []).some((r) => start <= fromApiDate(r.endDate) && fromApiDate(r.startDate) <= end);
    if (overlaps) errors['booked'] = true;

    const { tooLong: _t, booked: _b, ...others } = endCtrl.errors ?? {};
    const next = { ...others, ...errors };
    endCtrl.setErrors(Object.keys(next).length ? next : null);
    return null;
  }
}
