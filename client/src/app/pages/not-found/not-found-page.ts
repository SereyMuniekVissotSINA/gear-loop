import { Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { PageState } from '../../shared/page-state/page-state';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink, MatButtonModule, PageState],
  template: `
    <section class="page">
      <h1>Page not found</h1>
      <app-page-state kind="empty" icon="explore_off" message="We couldn't find that page. It may have moved or never existed.">
        <a mat-flat-button routerLink="/items">Go to Browse</a>
      </app-page-state>
    </section>
  `,
})
export class NotFoundPage {}
