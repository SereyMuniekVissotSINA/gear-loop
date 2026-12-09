import { detectImageLink, fileNameFromUrl } from './images';

describe('image link detection', () => {
  it('accepts web links, unwraps Google Images results, and keeps image data URLs', () => {
    expect(detectImageLink(' https://cdn.example.com/tent.jpg ')).toBe('https://cdn.example.com/tent.jpg');
    expect(detectImageLink('https://www.google.com/imgres?imgurl=https%3A%2F%2Fshop.example%2Fa.png&tbnid=x'))
      .toBe('https://shop.example/a.png');
    expect(detectImageLink('data:image/png;base64,iVBORw0KGgo=')).toBe('data:image/png;base64,iVBORw0KGgo=');
  });

  it('ignores ordinary text and unsafe or non-web addresses', () => {
    for (const text of ['my tent', 'example.com/a.jpg', 'javascript:alert(1)', 'file:///C:/a.jpg', 'ftp://x/a.png',
      'data:text/html;base64,PHA+', '', null]) {
      expect(detectImageLink(text)).toBeNull();
    }
  });

  it('names downloaded files after the end of the link', () => {
    expect(fileNameFromUrl('https://x.com/img/Blue%20Tent.webp?w=800', 'image/webp')).toBe('Blue-Tent.webp');
    expect(fileNameFromUrl('https://x.com/', 'image/png')).toBe('web-photo.png');
    expect(fileNameFromUrl('data:image/jpeg;base64,AAA', 'image/jpeg')).toBe('web-photo.jpg');
  });
});
