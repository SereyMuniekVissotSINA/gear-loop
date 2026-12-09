import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let auth: AuthService;
  const api = environment.apiUrl;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'login', children: [] }]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => backend.verify());

  function logIn(): void {
    auth.login('jordan@demo.edu', 'GearLoop123').subscribe();
    backend.expectOne(`${api}/auth/login`).flush({
      token: 'header.eyJzdWIiOiJ1MSJ9.signature',
      user: { _id: 'u1', name: 'Jordan', email: 'jordan@demo.edu', createdAt: '' },
    });
  }

  it('attaches the JWT as a Bearer token to API requests', () => {
    logIn();
    http.get(`${api}/dashboard`).subscribe();
    const req = backend.expectOne(`${api}/dashboard`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer header.eyJzdWIiOiJ1MSJ9.signature');
    req.flush({});
  });

  it('does not send the token to other sites', () => {
    logIn();
    http.get('https://example.com/data').subscribe();
    const req = backend.expectOne('https://example.com/data');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('logs the user out when the API answers 401', () => {
    logIn();
    expect(auth.isLoggedIn()).toBe(true);
    http.get(`${api}/dashboard`).subscribe({ error: () => undefined });
    backend.expectOne(`${api}/dashboard`).flush({ error: { message: 'expired' } }, { status: 401, statusText: 'Unauthorized' });
    expect(auth.isLoggedIn()).toBe(false);
  });
});
