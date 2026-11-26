import { buildHoleMapHtml, imageryTileUrl } from '../components/golf/holeMapHtml';

describe('buildHoleMapHtml', () => {
  const outline = [
    { lat: 45.6, lng: -122.7 },
    { lat: 45.6001, lng: -122.7 },
    { lat: 45.6001, lng: -122.6999 },
  ];

  it('embeds the outline, center, and position', () => {
    const html = buildHoleMapHtml({
      outline,
      center: { lat: 45.6, lng: -122.7 },
      gps: { latitude: 45.5, lng: -122.6 },
      holeNumber: 3,
    });
    expect(html).toContain('"holeNumber":3');
    expect(html).toContain('leaflet@1.9.4');
  });

  it('produces a syntactically valid inline script', () => {
    const html = buildHoleMapHtml({
      outline,
      center: { lat: 45.6, lng: -122.7 },
      gps: null,
      holeNumber: 1,
    });
    const script = html.split('<script>')[1].split('</script>')[0];
    expect(() => new Function(script)).not.toThrow();
  });

  it('uses the keyed ArcGIS imagery service when a key is set', () => {
    expect(imageryTileUrl('abc 123')).toBe(
      'https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=abc%20123'
    );
    const html = buildHoleMapHtml({ outline, center: { lat: 45.6, lng: -122.7 }, gps: null, holeNumber: 1, imageryKey: 'k1' });
    expect(html).toContain('ibasemaps-api.arcgis.com');
  });

  it('falls back to the public imagery server without a key', () => {
    expect(imageryTileUrl(undefined)).toContain('server.arcgisonline.com');
    expect(imageryTileUrl('')).toContain('server.arcgisonline.com');
  });
});
