import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { MonitoringService } from '../src/core/MonitoringService.js';
import { createInitialState, monitoringReducer, selectActiveAlerts } from '../src/core/monitoringReducer.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const src = new URL('../src/', import.meta.url);
function* sources(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
    if (entry.isDirectory()) yield* sources(path);
    else if (/\.[cm]?jsx?$/.test(entry.name)) yield path;
  }
}

test('D-45: temporary TRACE statements and debugger are absent from application source', () => {
  for (const path of sources(src)) {
    const code = readFileSync(path, 'utf8');
    assert.doesNotMatch(code, /\[TRACE(?:[\s\]]|$)/, path.pathname);
    assert.doesNotMatch(code, /\bdebugger\s*;/, path.pathname);
  }
});

test('D-45: obsolete bootstrap hook is removed and provider owns service lifecycle', () => {
  assert.equal(existsSync(new URL('hooks/useMonitoringBootstrap.js', src)), false);
  for (const path of sources(src)) {
    assert.doesNotMatch(readFileSync(path, 'utf8'), /\buseMonitoringBootstrap\b/, path.pathname);
  }
  const provider = read('src/core/MonitoringContext.jsx');
  assert.match(provider, /new MonitoringService\(/);
  assert.match(provider, /service\.initialize\(\)/);
  assert.match(provider, /service\.dispose\(\)/);
});

test('D-45: development-only route and lazy import are both guarded; production fallback retained (source contract)', () => {
  const app = read('src/App.jsx');
  assert.doesNotMatch(app, /import\s+CoreIntegrationTest\s+from/);
  assert.match(app, /const CoreIntegrationTest = import\.meta\.env\.DEV\s*\? lazy\(\(\) => import\("\.\/components\/CoreIntegrationTest\.jsx"\)\)\s*:\s*null/);
  assert.match(app, /\{import\.meta\.env\.DEV && CoreIntegrationTest && \(\s*<Route\s+path="core-test"/);
  assert.match(app, /path="\*"\s+element=\{<Navigate to="\/overview" replace \/>\}/);
  for (const name of ['overview', 'monitoring', 'events', 'devices', 'analytics']) {
    assert.ok(app.includes(`path="${name}"`));
  }
  const diagnostic = read('src/components/CoreIntegrationTest.jsx');
  assert.match(diagnostic, /return import\.meta\.env\.DEV\s*\? <CoreIntegrationTestContent \/>\s*:\s*<Navigate to="\/overview" replace \/>/);
});

test('D-45: invalid snapshot still reports error and preserves previous active alerts after debug cleanup', async t => {
  let state = createInitialState();
  let response = { devices: [{deviceId: 'd1'}], alerts: [{alertId: 'a1', deviceId: 'd1', status: 'WARN'}] };
  const socket = {
    subscribe(fn) { this.fn = fn; return () => { this.fn = null; }; },
    connect() { this.fn({ type: 'CONNECTION_ESTABLISHED' }); },
    disconnect() {},
  };
  const service = new MonitoringService({getOverview: async () => response}, socket, action => { state = monitoringReducer(state, action); });
  t.after(() => service.dispose());
  assert.equal(await service.initialize(), true);
  assert.equal(selectActiveAlerts(state).length, 1);
  response = { devices: null, alerts: [] };
  assert.equal(await service.refreshData(), false);
  assert.equal(state.error, 'Invalid monitoring snapshot.');
  assert.equal(state.connectionState.isStale, true);
  assert.equal(state.isLoading, false);
  assert.equal(selectActiveAlerts(state).length, 1);
});
