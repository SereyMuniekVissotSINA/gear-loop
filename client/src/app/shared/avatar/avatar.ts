import { Component, computed, input } from '@angular/core';

// Round avatar with the person's initials; the color is stable for each name.
@Component({
  selector: 'app-avatar',
  template: `<span class="avatar" [class]="'avatar avatar-' + tone()" [style.--avatar-size.px]="size()" aria-hidden="true">{{ initials() }}</span>`,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly size = input(32);

  protected readonly initials = computed(() =>
    this.name().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join(''),
  );
  protected readonly tone = computed(() => {
    let hash = 0;
    for (const ch of this.name()) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
    return Math.abs(hash) % 6;
  });
}
