import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Navbar } from './shared/navbar/navbar';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Navbar],
  template: `
    <a class="skip-link" href="#main">Skip to main content</a>
    <app-navbar />
    <main id="main" tabindex="-1">
      <router-outlet />
    </main>
  `,
})
export class App {}
