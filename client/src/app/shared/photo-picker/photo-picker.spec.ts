import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { PhotoChanges, PhotoPicker } from './photo-picker';

describe('PhotoPicker', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  });

  async function setup() {
    const fixture = TestBed.createComponent(PhotoPicker);
    const emitted: PhotoChanges[] = [];
    fixture.componentInstance.changed.subscribe((c) => emitted.push(c));
    fixture.componentRef.setInput('existing', [
      { _id: 'p1', src: 'http://x/p1' },
      { _id: 'p2', src: 'http://x/p2' },
      { _id: 'p3', src: 'http://x/p3' },
    ]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const click = async (label: string) => {
      (el.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement).click();
      await fixture.whenStable();
    };
    return { el, emitted, click };
  }

  it('shows saved photos with the first one marked as cover', async () => {
    const { el } = await setup();
    expect(el.querySelectorAll('.picker-thumb').length).toBe(3);
    expect(el.querySelector('.picker-thumb.is-cover img')?.getAttribute('src')).toBe('http://x/p1');
    expect(el.textContent).toContain('3 / 5 photos');
  });

  it('removing a saved photo reports its id for deletion', async () => {
    const { el, emitted, click } = await setup();
    await click('Remove photo 2');
    expect(el.querySelectorAll('.picker-thumb').length).toBe(2);
    expect(emitted.at(-1)).toEqual({ newPhotos: [], removePhotoIds: ['p2'], coverPhotoId: 'p1', coverNewIndex: undefined });
  });

  it('making a photo the cover moves it first', async () => {
    const { el, emitted, click } = await setup();
    await click('Make photo 3 the cover');
    expect(el.querySelector('.picker-thumb.is-cover img')?.getAttribute('src')).toBe('http://x/p3');
    expect(emitted.at(-1)?.coverPhotoId).toBe('p3');
  });

  it('fetches a pasted image link through the API and shows the server error if it is not an image', async () => {
    const fixture = TestBed.createComponent(PhotoPicker);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('input[type="url"]') as HTMLInputElement;
    const http = TestBed.inject(HttpTestingController);

    // Paste a link into the field: it is detected and fetched straight away.
    const paste = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(paste, 'clipboardData', {
      value: { files: [], getData: () => 'https://example.com/gear/tent.html' },
    });
    input.dispatchEvent(paste);
    expect(paste.defaultPrevented).toBe(true);

    const req = http.expectOne(`${environment.apiUrl}/photos/from-url`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ url: 'https://example.com/gear/tent.html' });
    const message = "That link isn't a JPEG, PNG or WebP image.";
    req.flush(new Blob([JSON.stringify({ error: { message, details: [{ field: 'url', message }] } })],
      { type: 'application/json' }), { status: 400, statusText: 'Bad Request' });

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el.querySelector('[role="alert"]')?.textContent).toContain(message);
    });
    expect(el.querySelectorAll('.picker-thumb').length).toBe(0);
    http.verify();
  });

  it('rejects text that is not a web address without calling the API', async () => {
    const fixture = TestBed.createComponent(PhotoPicker);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector('input[type="url"]') as HTMLInputElement;
    input.value = 'my tent photo';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    (el.querySelector('.picker-link button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('http:// or https://');
    TestBed.inject(HttpTestingController).verify();
  });
});
