import { Component, OnDestroy, effect, inject, input, output, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { firstValueFrom } from 'rxjs';
import { blobErrorMessage } from '../../core/api-errors';
import {
  MAX_PHOTOS, PhotoError, detectImageLink, fileNameFromUrl, imageLinkFromDrop, preparePhoto,
} from '../../core/images';
import { ItemService } from '../../core/item.service';

export interface PhotoChanges {
  newPhotos: File[];
  removePhotoIds: string[];
  coverPhotoId?: string;
  coverNewIndex?: number;
}

/** An existing photo: its id and an absolute URL to show it. */
export interface ExistingPhoto {
  _id: string;
  src: string;
}

interface Entry {
  key: string;
  src: string;
  photoId?: string;
  file?: File;
}

let nextKey = 0;

// Add (button, drag & drop, paste, or an image web link), remove and choose the cover photo.
// Up to 5 photos.
// Emits the changes for the form to send; nothing is uploaded until the form is saved.
@Component({
  selector: 'app-photo-picker',
  imports: [MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressSpinnerModule, MatTooltipModule],
  template: `
    <div class="picker" (paste)="onPaste($event)">
      <div class="picker-drop" [class.dragging]="dragging()" [class.full]="isFull()"
           (dragover)="onDragOver($event)" (dragleave)="dragging.set(false)" (drop)="onDrop($event)">
        <mat-icon class="picker-drop-icon" aria-hidden="true">add_photo_alternate</mat-icon>
        @if (isFull()) {
          <p><strong>{{ max }} photos added</strong>, the most an item can have.</p>
        } @else {
          <p><strong>Drag photos here</strong> (also from another website) or</p>
          <button mat-stroked-button type="button" (click)="fileInput.click()" [attr.aria-describedby]="hintId">
            <mat-icon>upload</mat-icon>Choose photos
          </button>
        }
        <p class="hint" [id]="hintId">Up to {{ max }} photos · JPEG, PNG or WebP · large photos are resized automatically</p>
        <input #fileInput type="file" accept="image/jpeg,image/png,image/webp" multiple hidden
               (change)="onFilesChosen($event)" aria-label="Choose photos" />
      </div>

      <div class="picker-link">
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="picker-link-field">
          <mat-label>Or paste an image link</mat-label>
          <mat-icon matPrefix aria-hidden="true">link</mat-icon>
          <input matInput type="url" inputmode="url" autocomplete="off" placeholder="https://example.com/photo.jpg"
                 [value]="link()" (input)="onLinkInput($event)" (keydown.enter)="onLinkEnter($event)"
                 [disabled]="isFull()" [attr.aria-describedby]="linkHintId" />
        </mat-form-field>
        <button mat-flat-button type="button" (click)="addLink()" [disabled]="isFull() || !link().trim()">
          <mat-icon>add_link</mat-icon>Add
        </button>
      </div>
      <p class="hint" [id]="linkHintId">
        Pasting a link adds it straight away. Tip: right-click a picture online and choose “Copy image address”.
      </p>

      @if (processing() > 0) {
        <p class="picker-status" role="status"><mat-spinner diameter="16" aria-hidden="true" /> Preparing photos…</p>
      }
      @for (msg of errors(); track $index) {
        <p class="field-error" role="alert">{{ msg }}</p>
      }
      @if (serverError()) {
        <p class="field-error" role="alert">{{ serverError() }}</p>
      }

      @if (entries().length) {
        <ul class="picker-grid" aria-label="Selected photos">
          @for (e of entries(); track e.key; let i = $index; let first = $first) {
            <li class="picker-thumb" [class.is-cover]="first">
              <img [src]="e.src" [alt]="'Photo ' + (i + 1) + (first ? ' (cover)' : '')" />
              @if (first) {
                <span class="picker-cover-badge"><mat-icon aria-hidden="true">star</mat-icon>Cover</span>
              } @else {
                <button type="button" class="picker-btn picker-btn-cover" (click)="makeCover(e)"
                        [attr.aria-label]="'Make photo ' + (i + 1) + ' the cover'" matTooltip="Make cover">
                  <mat-icon>star</mat-icon>
                </button>
              }
              <button type="button" class="picker-btn picker-btn-remove" (click)="remove(e)"
                      [attr.aria-label]="'Remove photo ' + (i + 1)" matTooltip="Remove">
                <mat-icon>close</mat-icon>
              </button>
            </li>
          }
        </ul>
      }
      <p class="hint picker-count">{{ entries().length }} / {{ max }} photos · the first photo is the cover shown on cards</p>
    </div>
  `,
})
export class PhotoPicker implements OnDestroy {
  readonly existing = input<ExistingPhoto[]>([]);
  readonly serverError = input('');
  readonly changed = output<PhotoChanges>();
  private readonly items = inject(ItemService);

  protected readonly max = MAX_PHOTOS;
  protected readonly hintId = `photo-hint-${nextKey++}`;
  protected readonly linkHintId = `photo-link-hint-${nextKey++}`;
  protected readonly link = signal('');
  protected readonly entries = signal<Entry[]>([]);
  protected readonly processing = signal(0);
  protected readonly errors = signal<string[]>([]);
  protected readonly dragging = signal(false);
  private removed: string[] = [];

  constructor() {
    // Start from the item's saved photos (edit mode).
    effect(() => {
      const existing = this.existing();
      untracked(() => {
        this.releaseUrls();
        this.entries.set(existing.map((p) => ({ key: `p${nextKey++}`, src: p.src, photoId: p._id })));
        this.removed = [];
      });
    });
  }

  ngOnDestroy(): void {
    this.releaseUrls();
  }

  protected isFull(): boolean {
    return this.entries().length + this.processing() >= MAX_PHOTOS;
  }

  protected onFilesChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.addFiles(Array.from(input.files ?? []));
    input.value = ''; // allow choosing the same file again
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    if (!this.isFull()) this.dragging.set(true);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    if (this.isFull()) return;
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (files.length) {
      this.addFiles(files);
      return;
    }
    // An image dragged from another web page arrives as its address, not as a file.
    const link = imageLinkFromDrop(event.dataTransfer);
    if (link) this.addFromUrl(link);
    else this.errors.set(["That didn't contain a photo. Try dragging the picture itself, or paste its link."]);
  }

  // Ctrl+V anywhere in the picker: a copied picture is added as a file, a copied link is fetched.
  protected onPaste(event: ClipboardEvent): void {
    if (this.isFull()) return;
    const files = Array.from(event.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
    if (files.length) {
      event.preventDefault();
      this.addFiles(files);
      return;
    }
    const link = detectImageLink(event.clipboardData?.getData('text'));
    if (link) {
      event.preventDefault();
      this.link.set('');
      this.addFromUrl(link);
    }
  }

  protected onLinkInput(event: Event): void {
    this.link.set((event.target as HTMLInputElement).value);
  }

  protected onLinkEnter(event: Event): void {
    event.preventDefault(); // don't submit the item form
    this.addLink();
  }

  protected addLink(): void {
    const text = this.link().trim();
    if (!text || this.isFull()) return;
    const link = detectImageLink(text);
    if (!link) {
      this.errors.set(['Enter a full web address starting with http:// or https://']);
      return;
    }
    this.link.set('');
    this.addFromUrl(link);
  }

  private async addFromUrl(url: string): Promise<void> {
    this.errors.set([]);
    this.processing.update((n) => n + 1);
    let file: File | null = null;
    try {
      const blob = url.startsWith('data:')
        ? await (await fetch(url)).blob()
        : await firstValueFrom(this.items.photoFromUrl(url));
      file = new File([blob], fileNameFromUrl(url, blob.type), { type: blob.type });
    } catch (error) {
      this.errors.set([await blobErrorMessage(error)]);
    } finally {
      this.processing.update((n) => n - 1);
    }
    if (file) await this.addFiles([file]);
  }

  protected remove(entry: Entry): void {
    if (entry.photoId) this.removed.push(entry.photoId);
    if (entry.file) URL.revokeObjectURL(entry.src);
    this.entries.update((list) => list.filter((e) => e !== entry));
    this.emit();
  }

  protected makeCover(entry: Entry): void {
    this.entries.update((list) => [entry, ...list.filter((e) => e !== entry)]);
    this.emit();
  }

  private async addFiles(files: File[]): Promise<void> {
    this.errors.set([]);
    const room = MAX_PHOTOS - this.entries().length - this.processing();
    if (files.length > room) {
      this.errors.update((e) => [...e, `Only ${room} more photo${room === 1 ? '' : 's'} can be added (max ${MAX_PHOTOS}).`]);
      files = files.slice(0, Math.max(0, room));
    }
    // Resize in parallel, but add the results in the order the user picked them.
    this.processing.update((n) => n + files.length);
    const results = await Promise.all(files.map(async (original): Promise<{ file?: File; error?: string }> => {
      try {
        return { file: await preparePhoto(original) };
      } catch (error) {
        return { error: error instanceof PhotoError ? error.message : `"${original.name}" couldn't be added.` };
      }
    }));
    this.processing.update((n) => n - files.length);

    const added: Entry[] = [];
    const failed: string[] = [];
    for (const r of results) {
      if (r.file) added.push({ key: `n${nextKey++}`, src: URL.createObjectURL(r.file), file: r.file });
      else if (r.error) failed.push(r.error);
    }
    this.entries.update((list) => [...list, ...added]);
    if (failed.length) this.errors.update((e) => [...e, ...failed]);
    this.emit();
  }

  private emit(): void {
    const list = this.entries();
    const newEntries = list.filter((e) => e.file);
    const cover = list[0];
    this.changed.emit({
      newPhotos: newEntries.map((e) => e.file!),
      removePhotoIds: [...this.removed],
      coverPhotoId: cover?.photoId,
      coverNewIndex: cover?.file ? newEntries.indexOf(cover) : undefined,
    });
  }

  private releaseUrls(): void {
    for (const e of this.entries()) if (e.file) URL.revokeObjectURL(e.src);
  }
}
