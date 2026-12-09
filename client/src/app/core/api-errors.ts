import { HttpErrorResponse } from '@angular/common/http';
import { AbstractControl, FormGroup } from '@angular/forms';

interface ApiErrorBody {
  error?: { message?: string; details?: { field: string; message: string }[] };
}

// One readable message for any failed request.
export function errorMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) {
      return "Can't reach the GearLoop server. Check your internet connection and try again.";
    }
    const message = (err.error as ApiErrorBody | null)?.error?.message;
    if (err.status >= 500) return message ?? 'The server had a problem. Please try again in a moment.';
    return message ?? `Request failed (${err.status}).`;
  }
  return 'Something unexpected went wrong. Please try again.';
}

// Same as errorMessage, for requests made with responseType 'blob' (the error body arrives as a Blob).
export async function blobErrorMessage(err: unknown): Promise<string> {
  if (err instanceof HttpErrorResponse && err.error instanceof Blob) {
    try {
      const body = JSON.parse(await err.error.text()) as ApiErrorBody;
      return errorMessage(new HttpErrorResponse({ error: body, status: err.status }));
    } catch {
      /* not JSON: fall through */
    }
  }
  return errorMessage(err);
}

export function isNotFound(err: unknown): boolean {
  return err instanceof HttpErrorResponse && (err.status === 404 || err.status === 400);
}

// Shows server-side validation messages under the matching form fields.
// Returns true if at least one message was attached to a field.
export function applyServerErrors(form: FormGroup, err: unknown, aliases: Record<string, string> = {}): boolean {
  if (!(err instanceof HttpErrorResponse)) return false;
  const details = (err.error as ApiErrorBody | null)?.error?.details ?? [];
  let applied = false;
  for (const { field, message } of details) {
    const control: AbstractControl | null = form.get(aliases[field] ?? field);
    if (control) {
      control.setErrors({ ...(control.errors ?? {}), server: message });
      control.markAsTouched();
      applied = true;
    }
  }
  return applied;
}
