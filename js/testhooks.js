// testhooks.js - test mode, used only when the page is opened from this computer's own test
// server (http://localhost:<port>/?testdata, see tools/devserver.ps1).  It opens the test server's
// data folder and offers window.drawmapTest for automated checks; every check reports counts
// and timings only, never the contents of the files.

import { HttpFolder, folderFromFileList } from './sources.js?v=22';
import { utmToLatLon, latLonToUtm, geodeticDistance } from './geo.js?v=22';

export function install(app) {
  const t = {
    status: 'opening',
    error: '',
    /** Load summary: per-layer counts and the extent (numbers only). */
    summary() {
      const s = app.getState();
      if (!s.data) return { status: t.status, error: t.error, statusText: document.getElementById('statusText').textContent.length };
      return {
        status: t.status,
        elapsedMs: Math.round(s.data.elapsedMs),
        searchBox: s.data.searchBox,
        layers: s.data.layers.map((l, k) => ({
          layer: s.cfg.layers[k].name, isLine: l.isLine, shapeType: l.shapeType, recordsRead: l.recordsRead,
          features: l.featureCount, vertices: l.vertexCount, symbol: l.symbolType, utmZone: l.utmZone, hasDbf: l.hasDbf,
        })),
        canvas: [s.W, s.H, s.dpr], zoom: s.zoomFactor, imageReady: !!s.mapImageView, renderBusy: s.renderBusy,
      };
    },
    /** The desktop /rendertest: a 1600 x 1000 map at zoom 1, 4, 16 and 64 (best of 3). */
    async renderTest() {
      const s = app.getState();
      const box = s.data.searchBox, width = 1600, height = 1000;
      const cosLat = Math.max(0.01, Math.cos((box.minY + box.maxY) / 2 * Math.PI / 180));
      const margin = 6 * 96 / 25.4;
      const views = [1, 4, 16, 64].map((zoom) => {
        const scale = Math.min((width - 2 * margin) / ((box.maxX - box.minX) * cosLat), (height - 2 * margin) / (box.maxY - box.minY)) * zoom;
        const cLon = (box.minX + box.maxX) / 2, cLat = (box.minY + box.maxY) / 2;
        const offX = width / 2 - (cLon - box.minX) * cosLat * scale, offY = height / 2 - (box.maxY - cLat) * scale;
        const kx = cosLat * scale;
        return { zoom, view: { kx, ky: scale, ox: offX - box.minX * kx, oy: offY + box.maxY * scale, width, height, dpr: 1 } };
      });
      const symbols = s.cfg.layers.map((lc, k) => ({
        sizePx: Math.max(s.data.layers[k].isLine ? 1 : 2, lc.symbolSizeMm * 96 / 25.4), color: lc.color,
      }));
      return (await app.request('renderTest', { views, symbols, background: s.cfg.background })).results;
    },
    /** ID lookups for features spread through every layer (see idTest in worker.js). */
    async idTest(samples = 200) {
      const s = app.getState();
      const halves = s.cfg.layers.map((lc, k) => Math.max(s.data.layers[k].isLine ? 1 : 2, lc.symbolSizeMm * 96 / 25.4) / 2);
      return (await app.request('idTest', { samples, halves })).results;
    },
    /** Compare geo.js with reference values: lines "U,zone,E,N,lat,lon" and "D,lat1,lon1,lat2,lon2,meters". */
    geoCheck(refText) {
      let maxLatLonDiff = 0, maxRoundTripM = 0, maxDistDiffM = 0, n = 0, d = 0;
      for (const line of refText.trim().split(/\r?\n/)) {
        const f = line.split(',');
        if (f[0] === 'U') {
          const [zone, e, nn, lat, lon] = f.slice(1).map(Number);
          const [lon2, lat2] = utmToLatLon(e, nn, zone);
          maxLatLonDiff = Math.max(maxLatLonDiff, Math.abs(lat2 - lat), Math.abs(lon2 - lon));
          const [e3, n3] = latLonToUtm(lat2, lon2, zone);
          maxRoundTripM = Math.max(maxRoundTripM, Math.hypot(e3 - e, n3 - nn));
          n++;
        } else if (f[0] === 'D') {
          const [a, b, c, e, m] = f.slice(1).map(Number);
          maxDistDiffM = Math.max(maxDistDiffM, Math.abs(geodeticDistance(a, b, c, e) - m));
          d++;
        }
      }
      return { utmPoints: n, maxLatLonDiffDeg: maxLatLonDiff, maxLatLonDiffMeters: maxLatLonDiff * 111320,
        maxRoundTripMeters: maxRoundTripM, distances: d, maxDistDiffMeters: maxDistDiffM };
    },
    setView: app.setView,
    /** Open File objects the way a folder chosen in the browser is opened (tests that path). */
    async openFiles(names) {
      const files = [];
      for (const n of names) files.push(new File([await (await fetch('/testdata/' + n)).blob()], n));
      t.status = 'opening';
      await app.openFolder(folderFromFileList(files));
      t.status = 'done';
    },
  };
  window.drawmapTest = t;
  const params = new URLSearchParams(location.search);
  const sub = params.get('testdata');
  const base = '/testdata/' + (sub ? sub.replace(/^\/+|\/+$/g, '') + '/' : '');
  app.openFolder(new HttpFolder(base, sub || 'testdata')).then(
    () => { t.status = 'done'; },
    (err) => { t.status = 'error'; t.error = String(err && err.message || err); });
}
