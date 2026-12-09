import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';
import { Item, ItemInput, ItemPage, ItemQuery } from './models';

@Injectable({ providedIn: 'root' })
export class ItemService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/items`;

  list(query: ItemQuery = {}): Observable<ItemPage> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') params = params.set(key, String(value));
    }
    return this.http.get<ItemPage>(this.url, { params });
  }

  mine(): Observable<Item[]> {
    return this.http.get<{ items: Item[] }>(`${this.url}/mine`).pipe(map((res) => res.items));
  }

  get(id: string): Observable<Item> {
    return this.http.get<Item>(`${this.url}/${id}`);
  }

  create(input: ItemInput): Observable<Item> {
    return this.http.post<Item>(this.url, toFormData(input));
  }

  update(id: string, input: ItemInput): Observable<Item> {
    return this.http.put<Item>(`${this.url}/${id}`, toFormData(input));
  }

  setAvailability(id: string, isAvailable: boolean): Observable<Item> {
    return this.http.patch<Item>(`${this.url}/${id}`, { isAvailable });
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }

  // Downloads an image from a pasted web link (through the API, since browsers can't read
  // most other sites' images directly). Nothing is saved until the item form is saved.
  photoFromUrl(url: string): Observable<Blob> {
    return this.http.post(`${environment.apiUrl}/photos/from-url`, { url }, { responseType: 'blob' });
  }

  // The API returns photo paths like /api/items/:id/photos/:photoId; make them absolute.
  photoSrc(photoUrl: string | null | undefined): string | null {
    if (!photoUrl) return null;
    return environment.apiUrl.replace(/\/api\/?$/, '') + photoUrl;
  }
}

// Multipart body so photos can be sent with the other fields.
function toFormData(input: ItemInput): FormData {
  const form = new FormData();
  form.append('name', input.name);
  form.append('category', input.category);
  form.append('condition', input.condition);
  form.append('description', input.description ?? '');
  form.append('maxLoanDays', String(input.maxLoanDays));
  form.append('pickupSpot', input.pickupSpot ?? '');
  form.append('isAvailable', String(input.isAvailable));
  for (const file of input.newPhotos ?? []) form.append('photos', file, file.name);
  for (const id of input.removePhotoIds ?? []) form.append('removePhotoIds', id);
  if (input.coverPhotoId) form.append('coverPhotoId', input.coverPhotoId);
  else if (input.coverNewIndex !== undefined) form.append('coverNewIndex', String(input.coverNewIndex));
  return form;
}
