import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { Router, RouterLink } from '@angular/router';
import { applyServerErrors, errorMessage, isNotFound } from '../../core/api-errors';
import { AuthService } from '../../core/auth.service';
import { ItemService } from '../../core/item.service';
import { CATEGORIES, CONDITIONS } from '../../core/labels';
import { Category, Condition, ItemInput } from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { PageState } from '../../shared/page-state/page-state';
import { ExistingPhoto, PhotoChanges, PhotoPicker } from '../../shared/photo-picker/photo-picker';

// Used for both "List an Item" (/items/new) and "Edit item" (/items/:id/edit).
@Component({
  selector: 'app-item-form-page',
  imports: [
    ReactiveFormsModule, RouterLink, MatFormFieldModule, MatInputModule, MatSelectModule, MatSlideToggleModule,
    MatButtonModule, MatIconModule, MatProgressSpinnerModule, PageState, PhotoPicker,
  ],
  templateUrl: './item-form-page.html',
})
export class ItemFormPage implements OnInit {
  private readonly itemsApi = inject(ItemService);
  private readonly notify = inject(NotifyService);
  private readonly router = inject(Router);
  private readonly me = inject(AuthService).user;

  /** Route parameter :id, only present when editing. */
  readonly id = input<string>();
  protected readonly isEdit = computed(() => !!this.id());

  protected readonly categories = CATEGORIES;
  protected readonly conditions = CONDITIONS;
  protected readonly state = signal<'loading' | 'ready' | 'notfound' | 'forbidden' | 'error'>('ready');
  protected readonly loadError = signal('');
  protected readonly saving = signal(false);
  protected readonly saveError = signal('');
  protected readonly existingPhotos = signal<ExistingPhoto[]>([]);
  protected readonly photoError = signal('');
  private photoChanges: PhotoChanges = { newPhotos: [], removePhotoIds: [] };

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    category: ['' as Category | '', Validators.required],
    condition: ['good' as Condition, Validators.required],
    maxLoanDays: [7 as number | null, [Validators.required, Validators.min(1), Validators.max(30), Validators.pattern(/^\d+$/)]],
    pickupSpot: ['', Validators.maxLength(100)],
    description: ['', Validators.maxLength(1000)],
    isAvailable: [true],
  });

  ngOnInit(): void {
    if (this.isEdit()) this.load();
  }

  protected load(): void {
    this.state.set('loading');
    this.itemsApi.get(this.id()!).subscribe({
      next: (item) => {
        if (item.ownerId._id !== this.me()?._id) {
          this.state.set('forbidden');
          return;
        }
        this.form.reset({
          name: item.name,
          category: item.category,
          condition: item.condition,
          maxLoanDays: item.maxLoanDays,
          pickupSpot: item.pickupSpot,
          description: item.description,
          isAvailable: item.isAvailable,
        });
        this.existingPhotos.set(item.photos.map((p) => ({ _id: p._id, src: this.itemsApi.photoSrc(p.url)! })));
        this.state.set('ready');
      },
      error: (err) => {
        this.loadError.set(errorMessage(err));
        this.state.set(isNotFound(err) ? 'notfound' : 'error');
      },
    });
  }

  protected onPhotosChanged(changes: PhotoChanges): void {
    this.photoChanges = changes;
    this.photoError.set('');
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const input: ItemInput = {
      name: value.name.trim(),
      category: value.category as Category,
      condition: value.condition,
      maxLoanDays: Number(value.maxLoanDays),
      pickupSpot: value.pickupSpot.trim(),
      description: value.description.trim(),
      isAvailable: value.isAvailable,
      ...this.photoChanges,
    };

    this.saving.set(true);
    this.saveError.set('');
    const request = this.isEdit() ? this.itemsApi.update(this.id()!, input) : this.itemsApi.create(input);
    request.subscribe({
      next: (item) => {
        this.notify.success(this.isEdit() ? 'Changes saved.' : `"${item.name}" is listed!`);
        this.router.navigate(['/items', item._id]);
      },
      error: (err) => {
        this.saving.set(false);
        const onFields = applyServerErrors(this.form, err);
        const details = (err?.error?.error?.details ?? []) as { field: string; message: string }[];
        const photoMsg = details.find((d) => d.field === 'photos')?.message;
        if (photoMsg) this.photoError.set(photoMsg);
        if (!onFields && !photoMsg) this.saveError.set(errorMessage(err));
        else this.saveError.set('Please fix the highlighted fields.');
      },
    });
  }
}
