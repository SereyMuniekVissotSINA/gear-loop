import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { BorrowRequest, RequestStatus } from './models';
import { RequestService } from './request.service';

describe('RequestService', () => {
  let service: RequestService;
  let http: HttpTestingController;

  const make = (status: RequestStatus): BorrowRequest => ({
    _id: 'r1', itemId: null, ownerId: { _id: 'owner', name: 'O' }, borrowerId: { _id: 'borrower', name: 'B' },
    startDate: '', endDate: '', message: '', status, isOverdue: false, createdAt: '',
  });

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(RequestService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('create() POSTs the request as JSON', () => {
    service.create({ itemId: 'i1', startDate: '2026-11-20', endDate: '2026-11-22', message: 'Hi' }).subscribe();
    const req = http.expectOne(`${environment.apiUrl}/requests`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ itemId: 'i1', startDate: '2026-11-20', endDate: '2026-11-22', message: 'Hi' });
    req.flush(make('pending'));
  });

  it('chat: loads the conversation, polls with ?after=, sends a message and reads the unread total', () => {
    const api = `${environment.apiUrl}/requests`;
    let thread: unknown[] = [];
    service.messages('r1').subscribe((m) => (thread = m));
    const all = http.expectOne(`${api}/r1/messages`);
    expect(all.request.method).toBe('GET');
    expect(all.request.params.has('after')).toBe(false);
    all.flush({ messages: [{ _id: 'm1', requestId: 'r1', senderId: 'borrower', body: 'Hi', createdAt: '2026-12-01T10:00:00Z' }] });
    expect(thread.length).toBe(1);

    service.messages('r1', '2026-12-01T10:00:00Z').subscribe();
    const newer = http.expectOne((r) => r.url === `${api}/r1/messages`);
    expect(newer.request.params.get('after')).toBe('2026-12-01T10:00:00Z');
    newer.flush({ messages: [] });

    service.sendMessage('r1', 'Please bring it back tomorrow').subscribe();
    const send = http.expectOne(`${api}/r1/messages`);
    expect(send.request.method).toBe('POST');
    expect(send.request.body).toEqual({ body: 'Please bring it back tomorrow' });
    send.flush({ _id: 'm2', requestId: 'r1', senderId: 'owner', body: 'Please bring it back tomorrow', createdAt: '' });

    let count = -1;
    service.unreadCount().subscribe((n) => (count = n));
    http.expectOne(`${api}/unread-count`).flush({ count: 3 });
    expect(count).toBe(3);
  });

  it('updateStatus() PATCHes the new status', () => {
    service.updateStatus('r1', 'approved').subscribe();
    const req = http.expectOne(`${environment.apiUrl}/requests/r1`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ status: 'approved' });
    req.flush({ request: make('approved'), autoDeclined: 0 });
  });

  it('only offers Approve/Decline to the owner of a pending request', () => {
    expect(service.actionsFor(make('pending'), 'owner').map((a) => a.status)).toEqual(['approved', 'declined']);
    expect(service.actionsFor(make('pending'), 'borrower')).toEqual([]);
    expect(service.actionsFor(make('picked_up'), 'borrower').map((a) => a.status)).toEqual(['returned']);
    expect(service.actionsFor(make('returned'), 'owner')).toEqual([]);
  });
});
