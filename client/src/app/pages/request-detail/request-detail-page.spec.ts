import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { BorrowRequest } from '../../core/models';
import { RequestDetailPage } from './request-detail-page';

// The lender's view of an overdue loan: how to reach the borrower, and the chat.
describe('RequestDetailPage', () => {
  const api = `${environment.apiUrl}/requests`;
  const daysAgo = (n: number) => {
    const d = new Date();
    return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() - n)).toISOString();
  };
  const overdueLoan: BorrowRequest = {
    _id: 'r1',
    itemId: { _id: 'i1', name: 'Camping tent', category: 'outdoors', photoUrl: null, pickupSpot: 'Wiest Hall lobby' },
    ownerId: { _id: 'owner', name: 'Jordan Miles', residence: 'Wiest Hall', email: 'jordan@campus.edu' },
    borrowerId: { _id: 'borrower', name: 'Casey Dunn', residence: 'Agnew Hall', email: 'casey@campus.edu' },
    startDate: daysAgo(6), endDate: daysAgo(3), message: 'For a camping trip', status: 'picked_up',
    isOverdue: true, createdAt: daysAgo(8), unreadMessages: 1, chatOpen: true,
  };

  beforeEach(() => {
    localStorage.setItem('gearloop.session', JSON.stringify({
      // A JWT-shaped token that expires in an hour (the app ignores expired or malformed ones).
      token: `x.${btoa(JSON.stringify({ sub: 'owner', exp: Math.floor(Date.now() / 1000) + 3600 }))}.y`, user: { _id: 'owner', name: 'Jordan Miles', email: 'jordan@campus.edu', createdAt: '' },
    }));
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
  });
  afterEach(() => localStorage.clear());

  it('shows the overdue warning with the borrower\'s email, the conversation, and sends a message', async () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(RequestDetailPage);
    fixture.componentRef.setInput('id', 'r1');
    await fixture.whenStable();

    http.expectOne(`${api}/r1`).flush({ request: overdueLoan, role: 'owner' });
    await fixture.whenStable();
    http.expectOne(`${api}/r1/messages`).flush({ messages: [
      { _id: 'm1', requestId: 'r1', senderId: 'borrower', body: 'Sorry, back on Friday!', createdAt: daysAgo(1) },
    ] });
    await fixture.whenStable();
    for (const r of http.match(`${api}/unread-count`)) r.flush({ count: 0 });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const alert = el.querySelector('.overdue-alert')!;
    expect(alert.textContent).toContain('Casey Dunn was due to return this 3 days ago');
    const email = alert.querySelector('a[href^="mailto:"]') as HTMLAnchorElement;
    expect(email.getAttribute('href')).toContain('mailto:casey@campus.edu?subject=');
    expect(decodeURIComponent(email.getAttribute('href')!)).toContain('Camping tent is overdue');
    expect(el.querySelector('.contact-card')?.textContent).toContain('casey@campus.edu');

    const bubbles = Array.from(el.querySelectorAll('.chat-msg')).map((m) => m.textContent);
    expect(bubbles[0]).toContain('For a camping trip');
    expect(bubbles[1]).toContain('Sorry, back on Friday!');

    // Write and send a message (Enter sends).
    const box = el.querySelector('textarea') as HTMLTextAreaElement;
    box.value = 'No problem, see you Friday at 5.';
    box.dispatchEvent(new Event('input'));
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    const send = http.expectOne((r) => r.method === 'POST' && r.url === `${api}/r1/messages`);
    expect(send.request.body).toEqual({ body: 'No problem, see you Friday at 5.' });
    send.flush({ _id: 'm2', requestId: 'r1', senderId: 'owner', body: 'No problem, see you Friday at 5.', createdAt: new Date().toISOString() });
    await fixture.whenStable();
    fixture.detectChanges();

    const mine = el.querySelectorAll('.chat-msg.mine');
    expect(mine[mine.length - 1].textContent).toContain('No problem, see you Friday at 5.');
    expect(box.value).toBe('');

    fixture.destroy(); // stops the message polling
    http.verify();
  });

  it('keeps email private while the request is pending', async () => {
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(RequestDetailPage);
    fixture.componentRef.setInput('id', 'r1');
    await fixture.whenStable();
    const pending: BorrowRequest = {
      ...overdueLoan, status: 'pending', isOverdue: false,
      borrowerId: { _id: 'borrower', name: 'Casey Dunn', residence: 'Agnew Hall' },
    };
    http.expectOne(`${api}/r1`).flush({ request: pending, role: 'owner' });
    await fixture.whenStable();
    http.expectOne(`${api}/r1/messages`).flush({ messages: [] });
    await fixture.whenStable();
    for (const r of http.match(`${api}/unread-count`)) r.flush({ count: 0 });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.overdue-alert')).toBeNull();
    expect(el.querySelector('a[href^="mailto:"]')).toBeNull();
    expect(el.querySelector('.contact-card')?.textContent).toContain('shared once the request is approved');
    expect(Array.from(el.querySelectorAll('.contact-actions button')).map((b) => b.textContent?.trim()))
      .toEqual(['Approve', 'Decline']);
    fixture.destroy();
  });
});
