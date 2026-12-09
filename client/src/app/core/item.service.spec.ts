import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { errorMessage } from './api-errors';
import { ItemService } from './item.service';
import { Item, ItemInput, ItemPage } from './models';

// HTTP service tests against Angular's mock HTTP backend (no real server).
describe('ItemService', () => {
  let service: ItemService;
  let http: HttpTestingController;
  const api = environment.apiUrl;

  const sampleItem = {
    _id: 'i1', name: 'Camping tent', category: 'outdoors', condition: 'good', description: '', photos: [],
    photoUrl: null, maxLoanDays: 7, pickupSpot: 'Lobby', isAvailable: true, onLoanUntil: null, isOverdue: false,
    ownerId: { _id: 'u1', name: 'Jordan' }, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z',
  } as Item;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ItemService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify()); // fails if any request was not expected

  it('list() sends search, filter and sort as query params and skips empty ones', () => {
    const page: ItemPage = { items: [sampleItem], total: 1, page: 1, pages: 1 };
    let result: ItemPage | undefined;

    service.list({ q: 'tent', category: 'outdoors', availableOn: '2026-11-20', sort: 'name', page: 1 }).subscribe((r) => (result = r));

    const req = http.expectOne((r) => r.url === `${api}/items`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('q')).toBe('tent');
    expect(req.request.params.get('category')).toBe('outdoors');
    expect(req.request.params.get('availableOn')).toBe('2026-11-20');
    expect(req.request.params.get('sort')).toBe('name');
    req.flush(page);

    expect(result?.items[0].name).toBe('Camping tent');

    service.list({ q: '', category: '' }).subscribe();
    const bare = http.expectOne(`${api}/items`);
    expect(bare.request.params.keys()).toEqual([]);
    bare.flush({ items: [], total: 0, page: 1, pages: 1 });
  });

  it('create() POSTs multipart form data including every photo', () => {
    const photo = new File(['x'], 'tent.png', { type: 'image/png' });
    const photo2 = new File(['y'], 'poles.jpg', { type: 'image/jpeg' });
    const input: ItemInput = {
      name: 'Camping tent', category: 'outdoors', condition: 'good', description: 'Sleeps 4',
      maxLoanDays: 7, pickupSpot: 'Lobby', isAvailable: true, newPhotos: [photo, photo2], coverNewIndex: 1,
    };
    let created: Item | undefined;

    service.create(input).subscribe((item) => (created = item));

    const req = http.expectOne(`${api}/items`);
    expect(req.request.method).toBe('POST');
    const body = req.request.body as FormData;
    expect(body.get('name')).toBe('Camping tent');
    expect(body.get('maxLoanDays')).toBe('7');
    expect(body.get('isAvailable')).toBe('true');
    expect((body.getAll('photos') as File[]).map((f) => f.name)).toEqual(['tent.png', 'poles.jpg']);
    expect(body.get('coverNewIndex')).toBe('1');
    req.flush(sampleItem, { status: 201, statusText: 'Created' });

    expect(created?._id).toBe('i1');
  });

  it('update() sends photo removals and the chosen cover', () => {
    service.update('i1', {
      name: 'Tent', category: 'outdoors', condition: 'good', description: '', maxLoanDays: 7, pickupSpot: '',
      isAvailable: true, removePhotoIds: ['p1', 'p2'], coverPhotoId: 'p3',
    }).subscribe();
    const req = http.expectOne(`${api}/items/i1`);
    expect(req.request.method).toBe('PUT');
    const body = req.request.body as FormData;
    expect(body.getAll('removePhotoIds')).toEqual(['p1', 'p2']);
    expect(body.get('coverPhotoId')).toBe('p3');
    expect(body.has('photos')).toBe(false);
    req.flush(sampleItem);
  });

  it('setAvailability() sends a PATCH with just the flag', () => {
    service.setAvailability('i1', false).subscribe();
    const req = http.expectOne(`${api}/items/i1`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ isAvailable: false });
    req.flush({ ...sampleItem, isAvailable: false });
  });

  it('get() surfaces a 404 with the server message', () => {
    let error: unknown;
    service.get('missing').subscribe({ error: (e) => (error = e) });

    http.expectOne(`${api}/items/missing`).flush({ error: { message: 'Item not found.' } }, { status: 404, statusText: 'Not Found' });

    expect(error).toBeInstanceOf(HttpErrorResponse);
    expect((error as HttpErrorResponse).status).toBe(404);
    expect(errorMessage(error)).toBe('Item not found.');
  });

  it('reports a network failure with a friendly message', () => {
    let error: unknown;
    service.mine().subscribe({ error: (e) => (error = e) });

    http.expectOne(`${api}/items/mine`).error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });

    expect(errorMessage(error)).toContain("Can't reach the GearLoop server");
  });

  it('photoFromUrl() POSTs the pasted link and returns the image bytes', () => {
    let received: Blob | undefined;
    service.photoFromUrl('https://example.com/tent.jpg').subscribe((b) => (received = b));
    const req = http.expectOne(`${api}/photos/from-url`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ url: 'https://example.com/tent.jpg' });
    expect(req.request.responseType).toBe('blob');
    const image = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });
    req.flush(image);
    expect(received?.type).toBe('image/jpeg');
  });

  it('builds absolute photo URLs from the API origin', () => {
    expect(service.photoSrc('/api/items/i1/photos/p1')).toBe(api.replace(/\/api$/, '') + '/api/items/i1/photos/p1');
    expect(service.photoSrc(null)).toBeNull();
  });
});
