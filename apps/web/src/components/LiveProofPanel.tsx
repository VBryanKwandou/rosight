'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, CheckCircle2, Image as ImageIcon, Terminal } from 'lucide-react';
import { useApp } from './AppProvider';

export function LiveProofPanel() {
  const { capturedPng, triggerCapture, lastRpc, t } = useApp();

  const verifiedChecks = [
    {
      label: 'MCP Stdio Protocol (v2.6) — 6/6 Automated Tests Pass',
      detail: '62 core tools, 1:1 OSM multipolygon courtyards + road endpoint extraction (ax/az/bx/bz), Simple-3D building:part converter, Studio Home control, Win32 modal responder, and RBXMX round-trip.',
    },
    {
      label: '1:1 Downtown LA Continuous Road Grid & Esri z=17 Roof Sampling',
      detail: '298 vehicular roads (0 truncated), 284 circular asphalt junction discs, 0 cross-cutting curbs, 95 zebra crossings, 105 buildings + 44 building:part tiers, 5 multipolygon courtyards, 88 Esri-sampled roofs, ONLY 2 Custom Base Warehouses.',
    },
    {
      label: '28 Enterable OSM Buildings with Furnished 2-Story Interiors',
      detail: '5,105 interior parts, 56 open double-doorway entrances, 24 walkable staircases, 336 2nd-floor mezzanine decks, transparent storefront windows, and 0 warehouse overlap.',
    },
    {
      label: 'Live Play Solo v3.0: Upright 5v5 R15 Bots, PerfStats-Clear HUD & Tactical Crates',
      detail: 'Non-lethal splash HP math + disabled Dead/FallingDown/Ragdoll states keep 100% of R15 bots upright during live fire (fallen: 0, deadState: 0, roofCount: 0), true multiplayer Teams (Blue vs Orange, maxPlayers 50, leaderstats Elims/Tags/Streak, live TEAM/FFA drawer), per-weapon clamped reload state (0 cross-weapon ammo drift), 4 weapons (PB-4 Carbine, SP-8 Shot, SMG-X Rapid, SR-90 Sniper) with 0 clipped hotbar labels, 12 realistic gunmetal tactical crates (4 Base Crates + 8 street crates >= 93 studs apart), close GTA/PUBG third-person camera (7-16 studs), SINGLE/BURST/AUTO fire modes, 2x/4x/8x dynamic Scope + rangefinder, verified APMOfficial BGM (233.3s), ScoreStrip at y=10 above Performance Stats, Minimap & Kill Feed below Performance Stats (y=92/118), 0 HUD overlaps, and 0 v3.0 Luau errors.',
    },
    {
      label: '1,385 Extended Actions, 315 Shortcuts & Dedicated Cloud Place',
      detail: 'Verified studio_home_control, Win32 capture & input dispatch, RBXMX export, and dedicated Downtown LA cloud placeId 121593600565407 (universeId 10792392337, version 20, Public live, maxPlayers 50, isContentRestricted: false, Shooter genre, Maturity: Mild).',
    },
  ];

  return (
    <section className="border-t border-[var(--border)] bg-[var(--card)]/30">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[var(--primary)]">
              {t.evidence.eyebrow}
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[var(--foreground)] sm:text-4xl">
              Verified Protocol Telemetry & Live PNG Capture
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-[var(--muted-foreground)] sm:text-base">
              Trigger a live PNG capture from the 3D WebGL viewport above or inspect the verified MCP test results.
            </p>
          </div>
          <button
            type="button"
            onClick={() => triggerCapture()}
            className="inline-flex min-h-[42px] items-center gap-2 self-start rounded-md bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-[var(--primary-foreground)] transition-colors duration-100 hover:bg-[var(--primary-hover)]"
          >
            <ImageIcon className="h-4 w-4" />
            <span>{t.actions.captureFrame}</span>
          </button>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          {/* Captured PNG Output or Instructions */}
          <div className="min-w-0 rounded-xl border border-[var(--border-strong)] bg-[var(--card)] p-5 lg:col-span-6">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <span className="font-mono text-xs font-semibold text-[var(--foreground)]">
                {t.workbench.capturedFrame}
              </span>
              <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
                image/png
              </span>
            </div>

            {capturedPng ? (
              <div className="mt-4">
                <img
                  src={capturedPng}
                  alt="Captured 3D Viewport PNG Frame"
                  className="w-full rounded-lg border border-[var(--border)] object-cover"
                />
                <p className="mt-2 font-mono text-[11px] text-[var(--connected)]">
                  Live WebGL PNG buffer captured directly from canvas.toDataURL(&apos;image/png&apos;).
                </p>
              </div>
            ) : (
              <div className="mt-4 flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--background)] p-6 text-center">
                <ImageIcon className="h-7 w-7 text-[var(--muted-foreground)]" />
                <p className="mt-3 text-sm font-medium text-[var(--foreground)]">
                  Click &quot;{t.actions.captureFrame}&quot; to snapshot the live 3D WebGL scene
                </p>
                <p className="mt-1 max-w-sm text-xs text-[var(--muted-foreground)]">
                  In local Roblox Studio, RoSight uses StudioCaptureService:CaptureScreenshot() and Win32 PrintWindow to return PNG buffers identically.
                </p>
              </div>
            )}

            <div className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--background)] p-3">
              <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">
                <Terminal className="h-3 w-3 text-[var(--primary)]" />
                <span>{t.actions.lastRpcLabel}</span>
              </div>
              <pre className="max-h-36 overflow-auto font-mono text-[11px] text-[var(--foreground)]">
                <code>{lastRpc}</code>
              </pre>
            </div>
          </div>

          {/* Verified Checklist */}
          <div className="flex min-w-0 flex-col justify-between rounded-xl border border-[var(--border-strong)] bg-[var(--card)] p-5 lg:col-span-6">
            <div>
              <h3 className="font-display text-lg font-semibold text-[var(--foreground)]">
                Automated Verification Suite
              </h3>
              <ul className="mt-4 space-y-3">
                {verifiedChecks.map((item) => (
                  <li
                    key={item.label}
                    className="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--background)] p-3"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--connected)]" />
                    <div>
                      <div className="text-xs font-semibold text-[var(--foreground)]">{item.label}</div>
                      <div className="mt-0.5 text-xs text-[var(--muted-foreground)]">{item.detail}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
              <a
                href="https://www.roblox.com/games/121593600565407/Downtown-LA-1-1-Paintball-Arena"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-[var(--primary)] px-3 py-1.5 font-mono text-xs font-semibold text-[var(--primary-foreground)] transition-colors duration-100 hover:bg-[var(--primary-hover)]"
              >
                <span>Open Downtown LA Arena on Roblox</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
              <Link
                href="/docs"
                className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[var(--primary)] hover:underline"
              >
                <span>Setup Guide</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Real Roblox Studio Captures (v2.6 Proof Gallery) */}
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div className="min-w-0 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--card)] p-4">
            <div className="mb-3 flex items-center justify-between border-b border-[var(--border)] pb-2">
              <span className="font-mono text-xs font-semibold text-[var(--foreground)]">
                1:1 Downtown LA Continuous Road Grid &amp; Skyline
              </span>
              <span className="font-mono text-[10px] text-[var(--connected)]">LIVE STUDIO v2.6</span>
            </div>
            <img
              src="/evidence/studio-paintball-city.png"
              alt="Live Roblox Studio 1:1 Downtown Los Angeles Continuous Asphalt Roads and Skyline"
              className="w-full rounded-lg border border-[var(--border)] object-cover"
            />
            <p className="mt-2.5 text-xs text-[var(--muted-foreground)]">
              298 vehicular roads, 284 circular asphalt junction discs, 0 cross-cutting curbs, 95 zebra crossings, Pershing Square Bell Tower &amp; fountain, and Millennium Biltmore courtyards.
            </p>
          </div>

          <div className="min-w-0 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--card)] p-4">
            <div className="mb-3 flex items-center justify-between border-b border-[var(--border)] pb-2">
              <span className="font-mono text-xs font-semibold text-[var(--foreground)]">
                {t.evidence.windowTitle}
              </span>
              <span className="font-mono text-[10px] text-[var(--connected)]">CLEAN EDIT IDE</span>
            </div>
            <img
              src="/evidence/studio-window-live.png"
              alt="Full Roblox Studio IDE Desktop Window Capture with Explorer, Properties and Clean Viewport"
              className="w-full rounded-lg border border-[var(--border)] object-cover"
            />
            <p className="mt-2.5 text-xs text-[var(--muted-foreground)]">
              Full Studio Ribbon, Explorer, Properties, and clean Edit-mode viewport with HUD hidden until Play Solo spawns.
            </p>
          </div>

          <div className="min-w-0 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--card)] p-4">
            <div className="mb-3 flex items-center justify-between border-b border-[var(--border)] pb-2">
              <span className="font-mono text-xs font-semibold text-[var(--foreground)]">
                Enterable Millennium Biltmore Doorway &amp; Furnished Interior
              </span>
              <span className="font-mono text-[10px] text-[var(--connected)]">28 ENTERABLE BUILDINGS</span>
            </div>
            <img
              src="/evidence/studio-game-injected.png"
              alt="Open Double Doorway into Millennium Biltmore Hotel Showing Walnut Staircase and Mezzanine Interior"
              className="w-full rounded-lg border border-[var(--border)] object-cover"
            />
            <p className="mt-2.5 text-xs text-[var(--muted-foreground)]">
              Wide open steel-framed lobby entrance with glass canopy, walnut staircase, 2nd-floor mezzanine balcony, lounge seating, columns, and zero glare.
            </p>
          </div>

          <div className="min-w-0 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--card)] p-4">
            <div className="mb-3 flex items-center justify-between border-b border-[var(--border)] pb-2">
              <span className="font-mono text-xs font-semibold text-[var(--foreground)]">
                Live Play Solo v3.0: Upright Bots, Clean Top Bar &amp; Crates
              </span>
              <span className="font-mono text-[10px] text-[var(--connected)]">VERSION 20 LIVE</span>
            </div>
            <img
              src="/evidence/studio-paintball-playtest.png"
              alt="Live Play Solo v3.0 Showing Top-Center Score Bar Above PerfStats, Live Kill Feed, 408-Primitive Minimap, Tactical Weapon Crates, SP-8 Shot Hotbar and Upright 5v5 R15 Bots"
              className="w-full rounded-lg border border-[var(--border)] object-cover"
            />
            <p className="mt-2.5 text-xs text-[var(--muted-foreground)]">
              Verified Play Solo v3.0: BLUE 6 | 7 ORANGE (y=10 above PerfStats), live kill feed &amp; 408-primitive minimap (below PerfStats), tactical gunmetal base &amp; street weapon crates (&gt;= 93 studs apart), PB-4 Carbine + SP-8 Shot hotbar, clamped per-weapon reload ammo, close 7-16 stud camera, 0 fallen/dead R15 bots, and 0 HUD overlaps.
            </p>
          </div>

          <div className="min-w-0 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--card)] p-4">
            <div className="mb-3 flex items-center justify-between border-b border-[var(--border)] pb-2">
              <span className="font-mono text-xs font-semibold text-[var(--foreground)]">
                Play Solo Inside Furnished OSM Building Lobby &amp; Mezzanine
              </span>
              <span className="font-mono text-[10px] text-[var(--connected)]">5,105 INTERIOR PARTS</span>
            </div>
            <img
              src="/evidence/studio-interior-playtest.png"
              alt="Player Standing Inside Furnished Millennium Biltmore Lobby with Staircase, Desks and Mezzanine"
              className="w-full rounded-lg border border-[var(--border)] object-cover"
            />
            <p className="mt-2.5 text-xs text-[var(--muted-foreground)]">
              Player walked physically through Door 1 via W key onto marble lobby floor beneath 30-stud ceiling, walnut staircase, mezzanine deck, frosted dividers, and storefront windows.
            </p>
          </div>

          <div className="min-w-0 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--card)] p-4">
            <div className="mb-3 flex items-center justify-between border-b border-[var(--border)] pb-2">
              <span className="font-mono text-xs font-semibold text-[var(--foreground)]">
                Interactive Fullscreen Downtown LA City Map [M]
              </span>
              <span className="font-mono text-[10px] text-[var(--connected)]">420 MAP PRIMITIVES</span>
            </div>
            <img
              src="/evidence/studio-fullmap-playtest.png"
              alt="Interactive Fullscreen Downtown LA City Map Showing Streets, Amber Enterables, Bases and Live Bots"
              className="w-full rounded-lg border border-[var(--border)] object-cover"
            />
            <p className="mt-2.5 text-xs text-[var(--muted-foreground)]">
              Live M-toggle map displaying named Downtown LA streets, amber enterable buildings, Pershing Square, Blue/Orange base warehouses, player position inside Biltmore, and active bots.
            </p>
          </div>
        </div>

        {/* 1:1 Satellite Tile Reference (Esri World Imagery z=17) */}
        <div className="mt-6 grid gap-6 rounded-xl border border-[var(--border-strong)] bg-[var(--card)] p-5 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-6">
            <div className="mb-3 flex items-center justify-between border-b border-[var(--border)] pb-2">
              <span className="font-mono text-xs font-semibold text-[var(--foreground)]">
                Esri World Imagery Satellite Reference (z=17 Downtown LA)
              </span>
              <span className="font-mono text-[10px] text-[var(--connected)]">1:1 GPS SOURCE</span>
            </div>
            <img
              src="/evidence/esri-downtown-la-satellite.png"
              alt="Esri World Imagery z=17 satellite mosaic of Pershing Square and Bunker Hill Downtown Los Angeles"
              className="w-full rounded-lg border border-[var(--border)] object-cover"
            />
          </div>
          <div className="flex min-w-0 flex-col justify-between lg:col-span-6">
            <div>
              <h3 className="font-display text-lg font-semibold text-[var(--foreground)]">
                Zero-Fiction 1:1 Real-Map Alignment
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[var(--muted-foreground)]">
                Every building courtyard, stepped skyscraper tier, fountain, park, tree, crosswalk, and parking lot in <code className="font-mono text-[var(--foreground)]">osm-la-1to1-arena.rbxlx</code> is derived from OpenStreetMap vertex rings and sampled directly from sunlit Esri World Imagery z=17 pixels at <code className="font-mono text-[var(--foreground)]">34.0490, -118.2533</code>.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-3">
                  <div className="font-mono text-base font-bold text-[var(--foreground)]">298 + 284</div>
                  <div className="text-[11px] text-[var(--muted-foreground)]">Roads + Junction Discs</div>
                </div>
                <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-3">
                  <div className="font-mono text-base font-bold text-[var(--foreground)]">28 / 5,105</div>
                  <div className="text-[11px] text-[var(--muted-foreground)]">Enterable Bldgs / Interior Parts</div>
                </div>
                <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-3">
                  <div className="font-mono text-base font-bold text-[var(--foreground)]">ONLY 2</div>
                  <div className="text-[11px] text-[var(--muted-foreground)]">Custom Base Warehouses</div>
                </div>
              </div>
            </div>
            <p className="mt-4 border-t border-[var(--border)] pt-3 font-mono text-[11px] text-[var(--muted-foreground)]">
              Tiles &copy; Esri World Imagery; Sentinel-2 Cloudless &copy; EOX; Map data &copy; OpenStreetMap contributors.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
