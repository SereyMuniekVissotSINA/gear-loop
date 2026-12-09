const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { app, request, startDB, stopDB, registerUser } = require('./helpers');
const { fetchImage, isPublicAddress } = require('../utils/fetchImage');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

describe('Add a photo from an image link', () => {
  let user;
  let site; // a small local "website" serving test images
  let base;

  before(async () => {
    await startDB();
    user = await registerUser();
    site = http.createServer((req, res) => {
      if (req.url === '/tent.png') return res.writeHead(200, { 'Content-Type': 'image/png' }).end(PNG);
      if (req.url === '/moved') return res.writeHead(302, { Location: '/tent.png' }).end();
      if (req.url === '/page.html') return res.writeHead(200, { 'Content-Type': 'text/html' }).end('<html>not an image</html>');
      if (req.url === '/to-file') return res.writeHead(302, { Location: 'file:///etc/passwd' }).end();
      res.writeHead(404).end();
    });
    await new Promise((resolve) => site.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${site.address().port}`;
  });
  after(async () => {
    site.close();
    await stopDB();
  });

  it('downloads a real image, follows redirects, and rejects links that are not images', async () => {
    const direct = await fetchImage(`${base}/tent.png`, { allowPrivate: true });
    assert.equal(direct.contentType, 'image/png');
    assert.ok(direct.buffer.equals(PNG));

    const redirected = await fetchImage(`${base}/moved`, { allowPrivate: true });
    assert.equal(redirected.contentType, 'image/png');

    await assert.rejects(fetchImage(`${base}/page.html`, { allowPrivate: true }),
      (err) => err.status === 400 && /isn't a JPEG, PNG or WebP/.test(err.message));
    await assert.rejects(fetchImage(`${base}/missing.png`, { allowPrivate: true }),
      (err) => err.status === 422 && /\(404\)/.test(err.message));
  });

  it('never fetches private, local or non-web addresses (SSRF protection)', async () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.1.10', '169.254.169.254', '::1', 'fd00::1', '::ffff:127.0.0.1']) {
      assert.equal(isPublicAddress(ip), false, `${ip} must be blocked`);
    }
    for (const ip of ['8.8.8.8', '151.101.1.69', '2606:4700::6810:84e5']) {
      assert.equal(isPublicAddress(ip), true, `${ip} is public`);
    }

    const cases = [
      ['http://127.0.0.1/tent.png', /private or local/],
      ['http://localhost/tent.png', /private or local/], // name that resolves to a private address
      ['http://169.254.169.254/latest/meta-data/', /private or local/], // cloud metadata service
      ['http://[::1]/tent.png', /private or local/],
      [`${base}/tent.png`, /standard web port/],
      ['ftp://example.com/tent.png', /Only http/],
      ['file:///etc/passwd', /Only http/],
      ['not a link', /full web address/]
    ];
    for (const [url, message] of cases) {
      const res = await request(app).post('/api/photos/from-url').set(user.auth).send({ url });
      assert.equal(res.status, 400, url);
      assert.match(res.body.error.message, message, url);
      assert.equal(res.body.error.details[0].field, 'url');
    }

    // Every redirect target is checked again (here even with the test-only allowPrivate on).
    await assert.rejects(fetchImage(`${base}/to-file`, { allowPrivate: true }), /Only http/);

    const noAuth = await request(app).post('/api/photos/from-url').send({ url: 'https://example.com/a.png' });
    assert.equal(noAuth.status, 401);
    const empty = await request(app).post('/api/photos/from-url').set(user.auth).send({ url: '' });
    assert.equal(empty.status, 400);
  });
});
