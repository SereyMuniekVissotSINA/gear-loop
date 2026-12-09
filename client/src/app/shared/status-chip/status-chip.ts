import { Component, computed, input } from '@angular/core';
import { STATUS_LABELS } from '../../core/labels';
import { RequestStatus } from '../../core/models';

// Colored pill for a request status. Overdue wins over the stored status.
@Component({
  selector: 'app-status-chip',
  template: `<span class="pill" [class]="'pill pill-' + tone()">{{ label() }}</span>`,
})
export class StatusChip {
  readonly status = input.required<RequestStatus>();
  readonly overdue = input(false);

  protected readonly label = computed(() => (this.overdue() ? 'Overdue' : STATUS_LABELS[this.status()]));
  protected readonly tone = computed(() => {
    if (this.overdue()) return 'danger';
    switch (this.status()) {
      case 'pending': return 'warn';
      case 'approved': return 'info';
      case 'picked_up': return 'info';
      case 'returned': return 'ok';
      default: return 'muted';
    }
  });
}
