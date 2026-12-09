import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';
import { BorrowRequest, NewRequestInput, RequestStatus, StatusUpdateResult } from './models';

export interface RequestAction {
  status: RequestStatus;
  label: string;
  primary?: boolean;
}

@Injectable({ providedIn: 'root' })
export class RequestService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/requests`;

  list(role?: 'sent' | 'received', status?: RequestStatus | ''): Observable<BorrowRequest[]> {
    let params = new HttpParams();
    if (role) params = params.set('role', role);
    if (status) params = params.set('status', status);
    return this.http.get<{ requests: BorrowRequest[] }>(this.url, { params }).pipe(map((res) => res.requests));
  }

  create(input: NewRequestInput): Observable<BorrowRequest> {
    return this.http.post<BorrowRequest>(this.url, input);
  }

  updateStatus(id: string, status: RequestStatus): Observable<StatusUpdateResult> {
    return this.http.patch<StatusUpdateResult>(`${this.url}/${id}`, { status });
  }

  cancel(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }

  // Mirrors the server's allowed status changes so we only show buttons that will work.
  actionsFor(request: BorrowRequest, myUserId: string | undefined): RequestAction[] {
    const isOwner = request.ownerId?._id === myUserId;
    switch (request.status) {
      case 'pending':
        return isOwner
          ? [{ status: 'approved', label: 'Approve', primary: true }, { status: 'declined', label: 'Decline' }]
          : [];
      case 'approved':
        return [{ status: 'picked_up', label: 'Mark picked up', primary: true }];
      case 'picked_up':
        return [{ status: 'returned', label: 'Mark returned', primary: true }];
      default:
        return [];
    }
  }
}
