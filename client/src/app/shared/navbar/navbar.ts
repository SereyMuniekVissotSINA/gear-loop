import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { UnreadService } from '../../core/unread.service';
import { Avatar } from '../avatar/avatar';

@Component({
  selector: 'app-navbar',
  imports: [MatButtonModule, MatIconModule, MatMenuModule, RouterLink, RouterLinkActive, Avatar],
  template: `
    <header class="topbar">
      <div class="topbar-inner">
        <a class="brand" routerLink="/" aria-label="GearLoop home">
          <span class="brand-mark" aria-hidden="true"><mat-icon>autorenew</mat-icon></span>
          <span class="brand-name">GearLoop</span>
        </a>

        @if (auth.user(); as user) {
          <nav class="nav-links" aria-label="Main">
            <a routerLink="/items" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }" ariaCurrentWhenActive="page">
              <mat-icon aria-hidden="true">explore</mat-icon>Browse
            </a>
            <a routerLink="/my-gear" routerLinkActive="active" ariaCurrentWhenActive="page">
              <mat-icon aria-hidden="true">inventory_2</mat-icon>My Gear
            </a>
            <a routerLink="/requests" routerLinkActive="active" ariaCurrentWhenActive="page">
              <mat-icon aria-hidden="true">swap_horiz</mat-icon>Requests
              @if (unread.count(); as n) {
                <span class="unread-badge" [attr.aria-label]="n + ' unread message' + (n === 1 ? '' : 's')">{{ n }}</span>
              }
            </a>
            <a routerLink="/dashboard" routerLinkActive="active" ariaCurrentWhenActive="page">
              <mat-icon aria-hidden="true">space_dashboard</mat-icon>Dashboard
            </a>
          </nav>
          <span class="spacer"></span>
          <a mat-flat-button routerLink="/items/new" class="topbar-cta"><mat-icon>add</mat-icon>List an item</a>
          <button type="button" class="avatar-button" [matMenuTriggerFor]="menu" [attr.aria-label]="'Account menu for ' + user.name">
            <app-avatar [name]="user.name" [size]="36" />
          </button>
          <mat-menu #menu="matMenu" xPosition="before">
            <div class="menu-who">
              <strong>{{ user.name }}</strong>
              <span>{{ user.email }}</span>
            </div>
            <a mat-menu-item routerLink="/my-gear"><mat-icon>inventory_2</mat-icon>My Gear</a>
            <button mat-menu-item type="button" (click)="auth.logout()"><mat-icon>logout</mat-icon>Log out</button>
          </mat-menu>
        } @else {
          <span class="spacer"></span>
          <a mat-button routerLink="/login">Log in</a>
          <a mat-flat-button routerLink="/register">Sign up</a>
        }
      </div>
    </header>
  `,
})
export class Navbar {
  protected readonly auth = inject(AuthService);
  protected readonly unread = inject(UnreadService);
}
