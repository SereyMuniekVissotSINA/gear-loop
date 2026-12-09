// Downloads an image from a web address a user pasted, so it can be added like a chosen file.
//
// The server fetches URLs typed by users, so it must not become a way to reach private
// machines (SSRF): only http/https on the standard ports, and every address the host name
// resolves to (checked at connect time, and again after each redirect) must be public.
const http = require('node:http');
const https = require('node:https');
const dns = require('node:dns');
const net = require('node:net');
const ApiError = require('./ApiError');
const { sniffImageType } = require('./imageType');

const MAX_DOWNLOAD_BYTES = 10 * 1024 * 1024; // the browser shrinks it to 2 MB afterwards
const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;

const blocked = new net.BlockList();
for (const [addr, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]
]) blocked.addSubnet(addr, prefix, 'ipv4');
for (const [addr, prefix] of [
  ['::', 128], ['::1', 128], ['64:ff9b::', 96], ['100::', 64], ['2001:db8::', 32],
  ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]
]) blocked.addSubnet(addr, prefix, 'ipv6');

function isPublicAddress(address) {
  const family = net.isIP(address);
  if (family === 0) return false;
  if (family === 6) {
    // IPv4-mapped (::ffff:10.0.0.1) is checked as the IPv4 address it stands for.
    const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (mapped) return !blocked.check(mapped[1], 'ipv4');
    return !blocked.check(address, 'ipv6');
  }
  return !blocked.check(address, 'ipv4');
}

const urlError = (message, status = 400) => new ApiError(status, message, [{ field: 'url', message }]);

function parseUrl(raw, { allowPrivate = false } = {}) {
  let url;
  try {
    url = new URL(String(raw).trim());
  } catch {
    throw urlError('Enter a full web address starting with http:// or https://');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw urlError('Only http:// and https:// image links can be added.');
  }
  if (url.username || url.password) throw urlError('Links with a user name or password are not allowed.');
  if (!allowPrivate && url.port && url.port !== (url.protocol === 'https:' ? '443' : '80')) {
    throw urlError('Image links must use the standard web port.');
  }
  return url;
}

// Resolves the host and refuses private addresses. Used as the socket's lookup, so the
// address checked is the one actually connected to (no DNS-rebinding gap).
function safeLookup(hostname, options, callback) {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err);
    const list = addresses.filter((a) => isPublicAddress(a.address));
    if (list.length !== addresses.length || list.length === 0) {
      return callback(urlError('That link points to a private or local address, which is not allowed.'));
    }
    if (options.all) return callback(null, list);
    callback(null, list[0].address, list[0].family);
  });
}

function download(url, { allowPrivate }) {
  return new Promise((resolve, reject) => {
    const host = url.hostname.replace(/^\[|\]$/g, '');
    // An IP written in the URL skips DNS lookup, so check it here.
    if (!allowPrivate && net.isIP(host) && !isPublicAddress(host)) {
      return reject(urlError('That link points to a private or local address, which is not allowed.'));
    }
    const client = url.protocol === 'https:' ? https : http;
    const req = client.get(url, {
      lookup: allowPrivate ? undefined : safeLookup,
      timeout: TIMEOUT_MS,
      headers: { 'User-Agent': 'GearLoop/1.0 (image fetch)', Accept: 'image/jpeg,image/png,image/webp,image/*;q=0.8' }
    }, (res) => {
      const { statusCode = 0, headers } = res;
      if (statusCode >= 300 && statusCode < 400 && headers.location) {
        res.resume();
        return resolve({ redirect: new URL(headers.location, url) });
      }
      if (statusCode !== 200) {
        res.resume();
        return reject(urlError(`The website answered with an error (${statusCode}). Check the link.`, 422));
      }
      if (Number(headers['content-length']) > MAX_DOWNLOAD_BYTES) {
        res.resume();
        return reject(urlError('That image is larger than 10 MB.', 413));
      }
      const chunks = [];
      let size = 0;
      res.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_DOWNLOAD_BYTES) {
          req.destroy();
          reject(urlError('That image is larger than 10 MB.', 413));
        } else chunks.push(chunk);
      });
      res.on('end', () => resolve({ buffer: Buffer.concat(chunks) }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(urlError('The website took too long to send the image.', 504)));
    req.on('error', (err) => reject(
      err instanceof ApiError ? err : urlError("Couldn't download from that link. Check the address and try again.", 422)
    ));
  });
}

/**
 * @param {string} raw the pasted link
 * @param {{ allowPrivate?: boolean }} options allowPrivate is only for tests against a local server
 * @returns {Promise<{ buffer: Buffer, contentType: string }>}
 */
async function fetchImage(raw, { allowPrivate = false } = {}) {
  let url = parseUrl(raw, { allowPrivate });
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const result = await download(url, { allowPrivate });
    if (result.redirect) {
      url = parseUrl(result.redirect.href, { allowPrivate });
      continue;
    }
    const contentType = sniffImageType(result.buffer);
    if (!contentType) {
      throw urlError("That link isn't a JPEG, PNG or WebP image. Right-click the picture and choose \"Copy image address\".");
    }
    return { buffer: result.buffer, contentType };
  }
  throw urlError('That link redirects too many times.', 422);
}

module.exports = { fetchImage, isPublicAddress, MAX_DOWNLOAD_BYTES };
