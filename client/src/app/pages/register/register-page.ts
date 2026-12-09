import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router, RouterLink } from '@angular/router';
import { applyServerErrors, errorMessage } from '../../core/api-errors';
import { AuthService } from '../../core/auth.service';
import { AuthLayout } from '../../shared/auth-layout/auth-layout';
import { NotifyService } from '../../core/notify.service';

export const EDU_EMAIL = /^[^\s@]+@[^\s@]+\.edu$/i;

function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const password = group.get('password')?.value;
  const confirm = group.get('confirmPassword');
  if (!confirm) return null;
  const mismatch = confirm.value && password !== confirm.value;
  // Keep the error on the confirm field so it shows under that input.
  const { mismatch: _old, ...rest } = confirm.errors ?? {};
  confirm.setErrors(mismatch ? { ...rest, mismatch: true } : Object.keys(rest).length ? rest : null);
  return null;
}

@Component({
  selector: 'app-register-page',
  imports: [ReactiveFormsModule, RouterLink, AuthLayout, MatFormFieldModule, MatInputModule, MatButtonModule, MatProgressSpinnerModule],
  templateUrl: './register-page.html',
})
export class RegisterPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notify = inject(NotifyService);

  protected readonly form = inject(FormBuilder).nonNullable.group(
    {
      name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(60)]],
      email: ['', [Validators.required, Validators.email, Validators.pattern(EDU_EMAIL)]],
      residence: ['', Validators.maxLength(80)],
      password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72), Validators.pattern(/^(?=.*[A-Za-z])(?=.*\d).+$/)]],
      confirmPassword: ['', Validators.required],
    },
    { validators: passwordsMatch },
  );
  protected readonly submitting = signal(false);
  protected readonly error = signal('');

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.error.set('');
    const { name, email, residence, password } = this.form.getRawValue();
    this.auth.register({ name: name.trim(), email: email.trim(), residence: residence.trim(), password }).subscribe({
      next: (res) => {
        this.notify.success(`Welcome to GearLoop, ${res.user.name.split(' ')[0]}!`);
        this.router.navigateByUrl('/items');
      },
      error: (err) => {
        if (!applyServerErrors(this.form, err)) this.error.set(errorMessage(err));
        this.submitting.set(false);
      },
    });
  }
}
