import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { loopbackRequest } from '../src/bridge.mjs';
import { dismissStudioDialogs, parseShortcutSpec, studioHomeAction } from '../src/desktop-input.mjs';
import { convertOsmElementsToCitySpec } from '../src/osm-city.mjs';
import { rbxmxXmlToTree, treeToRbxmxXml } from '../src/rbxmx.mjs';
import { CATALOG_STATS, EXTENDED_CATALOG, SHORTCUT_CATALOG } from '../src/tools/catalog-1000.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLI_PATH = path.resolve(__dirname, '..', 'bin', 'rosight.mjs');

test('rbxmx serializer & parser round-trip preserves hierarchy and typed properties', () => {
  const input = [
    {
      className: 'Model',
      properties: {
        Name: 'CalibrationRig',
      },
      children: [
        {
          className: 'Part',
          properties: {
            Name: 'Core',
            Anchored: true,
            Size: { $type: 'Vector3', x: 6, y: 6, z: 6 },
            Color: { $type: 'Color3', r: 1, g: 0.3, b: 0.18 },
            CFrame: { $type: 'CFrame', x: 0, y: 8, z: 0 },
          },
          children: [
            {
              className: 'Script',
              properties: {
                Name: 'BeaconSpin',
                Source: { $type: 'ProtectedString', value: 'print("RoSight Ready")' },
              },
              children: [],
            },
          ],
        },
      ],
    },
  ];
  const xml = treeToRbxmxXml(input);
  assert.match(xml, /<Item class="Model"/);
  assert.match(xml, /<ProtectedString name="Source">/);

  const parsed = rbxmxXmlToTree(xml);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].className, 'Model');
  assert.equal(parsed[0].properties.Name.value, 'CalibrationRig');
  assert.equal(parsed[0].children[0].properties.Size.x, 6);
  assert.equal(parsed[0].children[0].children[0].properties.Source.value, 'print("RoSight Ready")');
});

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const p = typeof addr === 'object' && addr ? addr.port : 44891;
      srv.close(() => resolve(p));
    });
    srv.on('error', reject);
  });
}

test('extended catalog has >= 1385 unique entries and >= 300 shortcuts with valid parsing', () => {
  assert.ok(EXTENDED_CATALOG.length >= 1385, `Expected >= 1385 catalog entries, got ${EXTENDED_CATALOG.length}`);
  assert.ok(SHORTCUT_CATALOG.length >= 300, `Expected >= 300 shortcuts, got ${SHORTCUT_CATALOG.length}`);
  const uniqueIds = new Set(EXTENDED_CATALOG.map((e) => e.id));
  assert.equal(uniqueIds.size, EXTENDED_CATALOG.length, 'Duplicate toolId detected in EXTENDED_CATALOG');
  assert.equal(CATALOG_STATS.total, EXTENDED_CATALOG.length);

  for (const sc of ['Ctrl+Z', 'Ctrl+Shift+V', 'Ctrl+Alt+S', 'Shift+F5', 'Alt+P', 'F', 'Shift+W']) {
    const parsed = parseShortcutSpec(sc);
    assert.ok(parsed.canonical.length > 0);
  }
  assert.throws(() => parseShortcutSpec('Ctrl+Alt+Delete'));
  assert.throws(() => parseShortcutSpec('Alt+F4'));
  assert.throws(() => parseShortcutSpec('Ctrl+NotARealKey'));
});

test('MCP stdio transport exposes 62 tools, 5 resources, 3 prompts, auth enforcement, shortcuts, catalog, and multi-AI shared broker proxy', async () => {
  const testPort = await getFreePort();
  const testHome = fs.mkdtempSync(path.join(os.tmpdir(), 'rosight-test-'));
  const token = 'test_rosight_bridge_token_0123456789abcdef';

  const env = {
    ...process.env,
    ROSIGHT_HOME: testHome,
    ROSIGHT_BRIDGE_PORT: String(testPort),
    ROSIGHT_BRIDGE_TOKEN: token,
  };

  const clientA = new Client({ name: 'test-client-a', version: '1.0.0' });
  const transportA = new StdioClientTransport({
    command: 'node',
    args: [CLI_PATH, 'stdio'],
    env,
  });

  const clientB = new Client({ name: 'test-client-b', version: '1.0.0' });
  const transportB = new StdioClientTransport({
    command: 'node',
    args: [CLI_PATH, 'stdio'],
    env,
  });

  let stopSim = false;
  try {
    await clientA.connect(transportA);

    const toolsRes = await clientA.listTools();
    assert.equal(toolsRes.tools.length, 62, `Expected 62 tools, got ${toolsRes.tools.length}`);

    const resourcesRes = await clientA.listResources();
    assert.equal(resourcesRes.resources.length, 5, `Expected 5 resources, got ${resourcesRes.resources.length}`);

    const promptsRes = await clientA.listPrompts();
    assert.equal(promptsRes.prompts.length, 3);

    const shortcutDry = await clientA.callTool({
      name: 'studio_send_shortcut',
      arguments: { shortcut: 'Ctrl+Shift+V', dryRun: true },
    });
    const shortcutDryJson = JSON.parse(shortcutDry.content[0].text);
    assert.equal(shortcutDryJson.ok, true);
    assert.equal(shortcutDryJson.canonical, 'Ctrl+Shift+V');

    const shortcutBlocked = await clientA.callTool({
      name: 'studio_send_shortcut',
      arguments: { shortcut: 'Ctrl+Alt+Delete', dryRun: true },
    });
    assert.equal(shortcutBlocked.isError, true);

    const listShortcutsRes = await clientA.callTool({
      name: 'studio_list_shortcuts',
      arguments: { modifier: 'ctrl_shift', limit: 20 },
    });
    const listShortcutsJson = JSON.parse(listShortcutsRes.content[0].text);
    assert.ok(listShortcutsJson.totalShortcuts >= 300);
    assert.ok(listShortcutsJson.shortcuts.length > 0);

    const searchRes = await clientA.callTool({
      name: 'studio_catalog_search',
      arguments: { category: 'prefabs', query: 'observatory', limit: 10 },
    });
    const searchJson = JSON.parse(searchRes.content[0].text);
    assert.ok(searchJson.totalCatalog >= 1250);
    assert.ok(searchJson.items.length >= 1);

    // Verify unauthorized bridge call is rejected with 401
    const unauth = await loopbackRequest({
      port: testPort,
      path: '/api/dispatch',
      method: 'POST',
      headers: { 'X-RoSight-Token': 'wrong-token' },
      body: { command: 'get_tree' },
    });
    assert.equal(unauth.status, 401);

    // Connect second MCP stdio client -> must enter Proxy mode cleanly without port collision
    await clientB.connect(transportB);

    // Register simulated Studio plugin session against broker
    const sessId = 'sim-studio-session-1';
    const reg = await loopbackRequest({
      port: testPort,
      path: '/plugin/register',
      method: 'POST',
      headers: { 'X-RoSight-Token': token },
      body: {
        sessionId: sessId,
        placeName: 'SimPlace.rbxlx',
        placeId: 0,
        mode: 'Edit',
        studioVersion: '0.675.0',
      },
    });
    assert.equal(reg.status, 200);

    // Start background simulated plugin poller
    const pollerPromise = (async () => {
      while (!stopSim) {
        const pollRes = await loopbackRequest({
          port: testPort,
          path: `/plugin/poll?sessionId=${sessId}&timeout=1500`,
          method: 'GET',
          headers: { 'X-RoSight-Token': token },
          timeoutMs: 4000,
        });
        const data = pollRes.json || {};
        for (const cmd of data.commands || []) {
          let result = { ok: true, echoedCommand: cmd.command };
          if (cmd.command === 'get_tree') {
            result = { name: 'game', className: 'DataModel', path: 'game', children: [] };
          } else if (cmd.command === 'capture_viewport') {
            result = {
              ok: true,
              width: 1,
              height: 1,
              byteLength: 68,
              base64Png:
                'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
            };
          }
          await loopbackRequest({
            port: testPort,
            path: '/plugin/result',
            method: 'POST',
            headers: { 'X-RoSight-Token': token },
            body: { id: cmd.id, ok: true, result },
          });
        }
      }
    })();

    // Client B (Proxy mode) reads status and dispatches get_tree + capture_viewport
    const statusCall = await clientB.callTool({ name: 'studio_get_status', arguments: {} });
    const statusJson = JSON.parse(statusCall.content[0].text);
    assert.equal(statusJson.connected, true);
    assert.equal(statusJson.sessions[0].placeName, 'SimPlace.rbxlx');

    const treeCall = await clientB.callTool({
      name: 'studio_get_tree',
      arguments: { rootPath: 'game', maxDepth: 2 },
    });
    const treeJson = JSON.parse(treeCall.content[0].text);
    assert.equal(treeJson.className, 'DataModel');

    const capCall = await clientA.callTool({ name: 'studio_capture_viewport', arguments: {} });
    assert.equal(capCall.content[0].type, 'image');
    assert.equal(capCall.content[0].mimeType, 'image/png');

    const batchRes = await clientB.callTool({
      name: 'studio_batch_execute',
      arguments: {
        steps: [
          { tool: 'studio_get_status', args: {} },
          { tool: 'studio_catalog_execute', args: { toolId: 'create_part', params: { name: 'BatchPart' } } },
        ],
      },
    });
    const batchJson = JSON.parse(batchRes.content[0].text);
    assert.equal(batchJson.ok, true);
    assert.equal(batchJson.executedCount, 2);

    const dismissDry = await clientB.callTool({
      name: 'studio_dismiss_overlays',
      arguments: { dryRun: true },
    });
    const dismissDryJson = JSON.parse(dismissDry.content[0].text);
    assert.equal(dismissDryJson.ok, true);
    assert.equal(dismissDryJson.dryRun, true);

    stopSim = true;
    await pollerPromise;
  } finally {
    stopSim = true;
    await clientB.close().catch(() => { });
    await clientA.close().catch(() => { });
    fs.rmSync(testHome, { recursive: true, force: true });
  }
});

test('dismissStudioDialogs reads, answers Review/Ignore, and closes real Win32 modal popup', async () => {
  if (process.platform !== 'win32') return;

  async function spawnAndAnswerModal(expectedButton) {
    const outFile = path.join(os.tmpdir(), `rosight-modal-${Date.now()}-${expectedButton}.txt`);
    const psScript = [
      'Add-Type -AssemblyName System.Windows.Forms,System.Drawing',
      '$form = New-Object System.Windows.Forms.Form',
      '$form.Text = "RobloxStudio"',
      '$form.Width = 420; $form.Height = 200; $form.StartPosition = "CenterScreen"; $form.TopMost = $true',
      '$lbl = New-Object System.Windows.Forms.Label',
      '$lbl.Text = "Auto Recovery File Found"',
      '$lbl.SetBounds(24, 24, 340, 28); $form.Controls.Add($lbl)',
      '$btnRev = New-Object System.Windows.Forms.Button',
      '$btnRev.Text = "Review"; $btnRev.SetBounds(180, 100, 90, 32)',
      `$btnRev.Add_Click({ Set-Content -Path "${outFile.replace(/\\/g, '\\\\')}" -Value "Review"; $form.Close() }); $form.Controls.Add($btnRev)`,
      '$btnIgn = New-Object System.Windows.Forms.Button',
      '$btnIgn.Text = "Ignore"; $btnIgn.SetBounds(280, 100, 90, 32)',
      `$btnIgn.Add_Click({ Set-Content -Path "${outFile.replace(/\\/g, '\\\\')}" -Value "Ignore"; $form.Close() }); $form.Controls.Add($btnIgn)`,
      '[void]$form.ShowDialog()',
    ].join('\n');
    const child = spawn('powershell.exe', ['-NoProfile', '-STA', '-Command', psScript], { stdio: 'ignore' });
    try {
      let res = null;
      const deadline = Date.now() + 18000;
      while (Date.now() < deadline) {
        res = await dismissStudioDialogs({
          preferredButtons: [expectedButton],
          closeFallback: false,
          processNames: ['powershell'],
        });
        if (res.dialogsFound >= 1 && res.dismissed.some((d) => d.title === 'RobloxStudio')) break;
        await new Promise((r) => setTimeout(r, 300));
      }
      assert.ok(res && res.dialogsFound >= 1, 'Expected real WinForms RobloxStudio modal to be detected');
      const match = res.dismissed.find((d) => d.title === 'RobloxStudio');
      assert.ok(match, 'Expected RobloxStudio dialog entry in dismissed[]');
      assert.ok(match.dialogText.includes('Auto Recovery File Found'), `Unexpected dialogText: ${match.dialogText}`);
      assert.ok(match.availableButtons.includes('Review') && match.availableButtons.includes('Ignore'));
      assert.equal(match.button, expectedButton);
      assert.equal(match.closedAfterAction, true);

      await new Promise((r) => setTimeout(r, 250));
      const clickedResult = fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8').trim() : '';
      assert.equal(clickedResult, expectedButton);
    } finally {
      try { child.kill(); } catch { }
      try { fs.rmSync(outFile, { force: true }); } catch { }
    }
  }

  await spawnAndAnswerModal('Ignore');
  await spawnAndAnswerModal('Review');
});

test('convertOsmElementsToCitySpec transforms real OSM polygons, building:part tiers, parks, trees & bus stops into 1:1 Roblox geometry', () => {
  const sampleElements = [
    { type: 'node', id: 1, lat: 34.0488, lon: -118.2535 },
    { type: 'node', id: 2, lat: 34.0488, lon: -118.2530 },
    { type: 'node', id: 3, lat: 34.0491, lon: -118.2530 },
    { type: 'node', id: 4, lat: 34.0491, lon: -118.2535 },
    { type: 'node', id: 5, lat: 34.0485, lon: -118.2540 },
    { type: 'node', id: 6, lat: 34.0495, lon: -118.2540 },
    { type: 'node', id: 7, lat: 34.0489, lon: -118.2533 },
    { type: 'node', id: 8, lat: 34.0489, lon: -118.2531 },
    { type: 'node', id: 9, lat: 34.0490, lon: -118.2531 },
    { type: 'node', id: 10, lat: 34.0490, lon: -118.2533 },
    { type: 'node', id: 11, lat: 34.0482, lon: -118.2537 },
    { type: 'node', id: 12, lat: 34.0482, lon: -118.2534 },
    { type: 'node', id: 13, lat: 34.0484, lon: -118.2534 },
    { type: 'node', id: 14, lat: 34.0484, lon: -118.2537 },
    { type: 'node', id: 15, lat: 34.0486, lon: -118.2538, tags: { natural: 'tree', species: 'Washingtonia robusta' } },
    { type: 'node', id: 16, lat: 34.0487, lon: -118.2540, tags: { highway: 'bus_stop', name: 'Grand / 5th' } },
    { type: 'node', id: 17, lat: 34.0489, lon: -118.2540, tags: { highway: 'crossing', crossing: 'zebra' } },
    // Multipolygon courtyard building nodes (outer 100-103, inner hole 104-107)
    { type: 'node', id: 100, lat: 34.0493, lon: -118.2548 },
    { type: 'node', id: 101, lat: 34.0493, lon: -118.2542 },
    { type: 'node', id: 102, lat: 34.0497, lon: -118.2542 },
    { type: 'node', id: 103, lat: 34.0497, lon: -118.2548 },
    { type: 'node', id: 104, lat: 34.0494, lon: -118.2546 },
    { type: 'node', id: 105, lat: 34.0494, lon: -118.2544 },
    { type: 'node', id: 106, lat: 34.0496, lon: -118.2544 },
    { type: 'node', id: 107, lat: 34.0496, lon: -118.2546 },
    { type: 'way', id: 3001, nodes: [100, 101, 102, 103, 100] },
    { type: 'way', id: 3002, nodes: [104, 105, 106, 107, 104] },
    {
      type: 'relation',
      id: 4001,
      members: [
        { type: 'way', ref: 3001, role: 'outer' },
        { type: 'way', ref: 3002, role: 'inner' },
      ],
      tags: { type: 'multipolygon', building: 'hotel', name: 'Sample Courtyard Hotel', height: '48' },
    },
    {
      type: 'way',
      id: 1001,
      nodes: [1, 2, 3, 4, 1],
      tags: { building: 'commercial', name: 'Sample Plaza Tower', 'building:levels': '10', height: '42', 'building:colour': '#F3F5DF', 'building:material': 'stone' },
    },
    {
      type: 'way',
      id: 1002,
      nodes: [7, 8, 9, 10, 7],
      tags: { 'building:part': 'yes', height: '80', min_height: '42', 'building:material': 'glass', 'building:colour': '#6488A8' },
    },
    {
      type: 'way',
      id: 1003,
      nodes: [11, 12, 13, 14, 11],
      tags: { leisure: 'park', name: 'Pershing Square Lawn' },
    },
    {
      type: 'way',
      id: 1004,
      nodes: [104, 105, 106, 107, 104],
      tags: { amenity: 'fountain', name: 'Courtyard Fountain' },
    },
    {
      type: 'way',
      id: 2001,
      nodes: [5, 6],
      tags: { highway: 'secondary', name: 'South Grand Avenue' },
    },
  ];
  const spec = convertOsmElementsToCitySpec(sampleElements, { scaleStudsPerMeter: 2.8 });
  assert.equal(spec.buildings.length, 2);
  const hotel = spec.buildings.find((b) => b.name === 'Sample Courtyard Hotel');
  const tower = spec.buildings.find((b) => b.name === 'Sample Plaza Tower');
  assert.ok(hotel && hotel.isMultipolygon && hotel.innerPolygons.length === 1, 'Expected multipolygon courtyard building with inner hole');
  assert.ok(hotel.triangles.length >= 6, 'Expected punctured ear-clipped triangles around inner courtyard');
  assert.ok(tower && tower.polygon.length >= 4, 'Expected true polygon vertices');
  assert.equal(tower.colour, '#F3F5DF');
  assert.equal(tower.material, 'Slate');
  assert.equal(spec.buildingParts.length, 1);
  assert.ok(spec.buildingParts[0].minHeightStuds > 0 && spec.buildingParts[0].heightStuds > spec.buildingParts[0].minHeightStuds);
  assert.equal(spec.buildingParts[0].material, 'Glass');
  assert.equal(spec.parks.length, 1);
  assert.ok(spec.parks[0].triangles.length >= 2);
  assert.equal(spec.waterFeatures.length, 1);
  assert.equal(spec.crossings.length, 1);
  assert.equal(spec.trees.length, 1);
  assert.equal(spec.busStops.length, 1);
  assert.equal(spec.busStops[0].name, 'Grand / 5th');
  assert.equal(spec.roads.length, 1);
  assert.equal(spec.roads[0].name, 'South Grand Avenue');
  assert.ok(Number.isFinite(spec.roads[0].ax) && Number.isFinite(spec.roads[0].az));
  assert.ok(Number.isFinite(spec.roads[0].bx) && Number.isFinite(spec.roads[0].bz));
  assert.ok(spec.namedRoads.includes('South Grand Avenue'));
  assert.ok(spec.openSlots.length >= 2, 'Expected >= 2 clear openSlots for Team Base Warehouses');
  assert.ok(spec.satelliteReference && spec.satelliteReference.centerTile.esriUrl.includes('server.arcgisonline.com'));
});

test('studioHomeAction detects Studio Home window, reads welcome greeting, and clicks sidebar navigation items', async () => {
  if (process.platform !== 'win32') return;
  const outFile = path.join(os.tmpdir(), `rosight-home-${Date.now()}.txt`);
  const psScript = [
    'Add-Type -AssemblyName System.Windows.Forms,System.Drawing',
    '$form = New-Object System.Windows.Forms.Form',
    '$form.Text = "Roblox Studio"',
    '$form.Width = 720; $form.Height = 480; $form.StartPosition = "CenterScreen"; $form.TopMost = $true',
    '$lbl = New-Object System.Windows.Forms.Label',
    '$lbl.Text = "Welcome, nayrbryanGaming"',
    '$lbl.SetBounds(210, 24, 340, 32); $form.Controls.Add($lbl)',
    '$tabs = @("New Experience","Recents","Home","Experiences","Templates","Archive")',
    'for ($i = 0; $i -lt $tabs.Count; $i++) {',
    '  $btn = New-Object System.Windows.Forms.Button',
    '  $btn.Text = $tabs[$i]',
    '  $btn.SetBounds(16, 80 + ($i * 44), 160, 36)',
    `  $btn.Add_Click({ param($s,$e) Set-Content -Path "${outFile.replace(/\\/g, '\\\\')}" -Value $s.Text }); $form.Controls.Add($btn)`,
    '}',
    '[void]$form.ShowDialog()',
  ].join('\n');

  const child = spawn('powershell.exe', ['-NoProfile', '-STA', '-Command', psScript], { stdio: 'ignore' });
  try {
    let statusRes = null;
    const deadline = Date.now() + 18000;
    while (Date.now() < deadline) {
      statusRes = await studioHomeAction({ action: 'status', processNames: ['powershell'] });
      if (statusRes.homeWindowFound) break;
      await new Promise((r) => setTimeout(r, 300));
    }
    assert.ok(statusRes && statusRes.homeWindowFound, 'Expected mock Roblox Studio Home window');
    assert.ok(statusRes.welcomeText.includes('nayrbryanGaming'), `Unexpected welcomeText: ${statusRes.welcomeText}`);
    assert.ok(statusRes.elements.some((e) => e.name === 'Templates'));

    const navRes = await studioHomeAction({ action: 'navigate', targetName: 'Templates', processNames: ['powershell'] });
    assert.equal(navRes.clicked, true);
    assert.equal(navRes.matchedElement, 'Templates');
    await new Promise((r) => setTimeout(r, 400));
    const logged = fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8').trim() : '';
    assert.equal(logged, 'Templates');
  } finally {
    try { child.kill(); } catch { }
    try { fs.rmSync(outFile, { force: true }); } catch { }
  }
});
