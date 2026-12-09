import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth.guard';

// Pages are lazy-loaded so the first load stays small.
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'items' },
  {
    path: 'login',
    title: 'Log in · GearLoop',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/login/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'register',
    title: 'Sign up · GearLoop',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/register/register-page').then((m) => m.RegisterPage),
  },
  {
    path: '',
    canActivate: [authGuard],
    children: [
      { path: 'items', title: 'Browse Gear · GearLoop', loadComponent: () => import('./pages/browse/browse-page').then((m) => m.BrowsePage) },
      { path: 'items/new', title: 'List an Item · GearLoop', loadComponent: () => import('./pages/item-form/item-form-page').then((m) => m.ItemFormPage) },
      { path: 'items/:id', title: 'Item · GearLoop', loadComponent: () => import('./pages/item-detail/item-detail-page').then((m) => m.ItemDetailPage) },
      { path: 'items/:id/edit', title: 'Edit Item · GearLoop', loadComponent: () => import('./pages/item-form/item-form-page').then((m) => m.ItemFormPage) },
      { path: 'my-gear', title: 'My Gear · GearLoop', loadComponent: () => import('./pages/my-gear/my-gear-page').then((m) => m.MyGearPage) },
      { path: 'requests', title: 'Requests · GearLoop', loadComponent: () => import('./pages/requests/requests-page').then((m) => m.RequestsPage) },
      { path: 'requests/:id', title: 'Request · GearLoop', loadComponent: () => import('./pages/request-detail/request-detail-page').then((m) => m.RequestDetailPage) },
      { path: 'dashboard', title: 'Dashboard · GearLoop', loadComponent: () => import('./pages/dashboard/dashboard-page').then((m) => m.DashboardPage) },
    ],
  },
  { path: '**', title: 'Not found · GearLoop', loadComponent: () => import('./pages/not-found/not-found-page').then((m) => m.NotFoundPage) },
];
