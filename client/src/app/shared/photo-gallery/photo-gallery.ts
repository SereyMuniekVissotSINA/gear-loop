import { Component, computed, effect, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

// Item photo viewer: large photo, previous/next, and a thumbnail strip.
@Component({
  selector: 'app-photo-gallery',
  imports: [MatIconModule],
  template: `
    <div class="gallery">
      <div class="gallery-main" [class]="'gallery-main cat-' + category()" tabindex="0"
           role="group" [attr.aria-label]="photos().length ? name() + ' photos' : name()" (keydown)="onKey($event)">
        @if (current(); as src) {
          <img [src]="src" [alt]="name() + ', photo ' + (index() + 1) + ' of ' + photos().length" />
        } @else {
          <div class="gallery-empty">
            <mat-icon aria-hidden="true">{{ icon() }}</mat-icon>
            <span>No photos yet</span>
          </div>
        }
        @if (photos().length > 1) {
          <button type="button" class="gallery-nav prev" (click)="go(-1)" aria-label="Previous photo"><mat-icon>chevron_left</mat-icon></button>
          <button type="button" class="gallery-nav next" (click)="go(1)" aria-label="Next photo"><mat-icon>chevron_right</mat-icon></button>
          <span class="gallery-count" aria-live="polite">{{ index() + 1 }} / {{ photos().length }}</span>
        }
      </div>
      @if (photos().length > 1) {
        <div class="gallery-thumbs">
          @for (src of photos(); track src; let i = $index) {
            <button type="button" class="gallery-thumb" [class.active]="i === index()" (click)="index.set(i)"
                    [attr.aria-label]="'Show photo ' + (i + 1)" [attr.aria-current]="i === index() ? 'true' : null">
              <img [src]="src" alt="" loading="lazy" />
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class PhotoGallery {
  readonly photos = input<string[]>([]);
  readonly name = input('');
  readonly icon = input('category');
  readonly category = input('other');

  protected readonly index = signal(0);
  protected readonly current = computed(() => this.photos()[this.index()] ?? null);

  constructor() {
    // Back to the first photo whenever a different set of photos arrives.
    effect(() => {
      this.photos();
      this.index.set(0);
    });
  }

  protected go(step: number): void {
    const n = this.photos().length;
    if (n) this.index.update((i) => (i + step + n) % n);
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft') { this.go(-1); event.preventDefault(); }
    if (event.key === 'ArrowRight') { this.go(1); event.preventDefault(); }
  }
}
