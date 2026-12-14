import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const WIN32_CAPTURE_CSHARP = `
using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public static class RoSightWin32 {
  [StructLayout(LayoutKind.Sequential)]
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }

  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr dpiFlag);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsHungAppWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hwnd, IntPtr hdcBlt, uint nFlags);
  [DllImport("user32.dll")] public static extern int GetWindowTextLength(IntPtr hWnd);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, System.Text.StringBuilder lpString, int nMaxCount);

  static RoSightWin32() {
    try { SetProcessDpiAwarenessContext((IntPtr)(-4)); } catch {}
  }

  public static string ListStudioWindows() {
    var procs = Process.GetProcessesByName("RobloxStudioBeta");
    var pids = new System.Collections.Generic.HashSet<uint>();
    foreach (var p in procs) pids.Add((uint)p.Id);
    var sb = new System.Text.StringBuilder("[");
    int count = 0;
    EnumWindows((hWnd, lParam) => {
      if (!IsWindowVisible(hWnd)) return true;
      uint pid;
      GetWindowThreadProcessId(hWnd, out pid);
      if (!pids.Contains(pid)) return true;
      if (IsHungAppWindow(hWnd)) return true;
      string t = GetWindowTitle(hWnd);
      if (string.IsNullOrWhiteSpace(t)) return true;
      RECT r;
      if (!GetWindowRect(hWnd, out r)) return true;
      int w = Math.Max(0, r.Right - r.Left);
      int h = Math.Max(0, r.Bottom - r.Top);
      if (w < 400 || h < 300) return true;
      bool isHome = string.Equals(t.Trim(), "Roblox Studio", StringComparison.OrdinalIgnoreCase);
      if (count > 0) sb.Append(",");
      sb.AppendFormat(
        "{{\\"hwnd\\":\\"{0}\\",\\"pid\\":{1},\\"title\\":\\"{2}\\",\\"isHomePage\\":{3},\\"width\\":{4},\\"height\\":{5}}}",
        hWnd.ToInt64(), pid, t.Replace("\\\\", "\\\\\\\\").Replace("\\"", "\\\\\\""), isHome ? "true" : "false", w, h
      );
      count++;
      return true;
    }, IntPtr.Zero);
    sb.Append("]");
    return sb.ToString();
  }

  public static IntPtr FindStudioWindow(string windowTarget) {
    var procs = Process.GetProcessesByName("RobloxStudioBeta");
    if (procs.Length == 0) return IntPtr.Zero;
    var pids = new System.Collections.Generic.HashSet<uint>();
    foreach (var p in procs) pids.Add((uint)p.Id);

    string filter = string.IsNullOrWhiteSpace(windowTarget) ? "auto" : windowTarget.Trim();
    IntPtr best = IntPtr.Zero;
    long bestArea = 0;

    EnumWindows((hWnd, lParam) => {
      if (!IsWindowVisible(hWnd)) return true;
      uint pid;
      GetWindowThreadProcessId(hWnd, out pid);
      if (!pids.Contains(pid)) return true;
      if (IsHungAppWindow(hWnd)) return true;
      string title = GetWindowTitle(hWnd);
      if (string.IsNullOrWhiteSpace(title)) return true;
      RECT r;
      if (!GetWindowRect(hWnd, out r)) return true;
      long w = Math.Max(0, r.Right - r.Left);
      long h = Math.Max(0, r.Bottom - r.Top);
      if (w < 400 || h < 300) return true;
      bool isHome = string.Equals(title.Trim(), "Roblox Studio", StringComparison.OrdinalIgnoreCase);

      if (string.Equals(filter, "home", StringComparison.OrdinalIgnoreCase)) {
        if (!isHome) return true;
      } else if (string.Equals(filter, "editor", StringComparison.OrdinalIgnoreCase)) {
        if (isHome) return true;
      } else if (!string.Equals(filter, "auto", StringComparison.OrdinalIgnoreCase)) {
        if (title.IndexOf(filter, StringComparison.OrdinalIgnoreCase) < 0) return true;
      }

      long area = w * h;
      if (area > bestArea) {
        bestArea = area;
        best = hWnd;
      }
      return true;
    }, IntPtr.Zero);

    if (best == IntPtr.Zero && string.Equals(filter, "auto", StringComparison.OrdinalIgnoreCase) && procs[0].MainWindowHandle != IntPtr.Zero) {
      best = procs[0].MainWindowHandle;
    }
    return best;
  }

  public static string GetWindowTitle(IntPtr hWnd) {
    if (IsHungAppWindow(hWnd)) return "";
    int len = GetWindowTextLength(hWnd);
    if (len <= 0) return "";
    var sb = new System.Text.StringBuilder(len + 2);
    GetWindowText(hWnd, sb, sb.Capacity);
    return sb.ToString();
  }

  private static bool IsMostlyBlack(Bitmap bmp) {
    int samples = 0;
    int nonBlack = 0;
    int stepX = Math.Max(1, bmp.Width / 24);
    int stepY = Math.Max(1, bmp.Height / 16);
    for (int y = stepY; y < bmp.Height - stepY; y += stepY) {
      for (int x = stepX; x < bmp.Width - stepX; x += stepX) {
        samples++;
        Color c = bmp.GetPixel(x, y);
        if (c.R > 8 || c.G > 8 || c.B > 8) nonBlack++;
      }
    }
    return samples > 0 && nonBlack < (samples / 15);
  }

  public static string CaptureStudio(string region, int maxWidth, bool includePopups, string windowTarget) {
    IntPtr hWnd = FindStudioWindow(windowTarget);
    if (hWnd == IntPtr.Zero) throw new Exception("NO_STUDIO_WINDOW");

    if (IsIconic(hWnd)) ShowWindow(hWnd, 9);
    RECT r;
    if (!GetWindowRect(hWnd, out r)) throw new Exception("GET_RECT_FAILED");
    int fullW = Math.Max(1, r.Right - r.Left);
    int fullH = Math.Max(1, r.Bottom - r.Top);

    using (var fullBmp = new Bitmap(fullW, fullH, PixelFormat.Format24bppRgb)) {
      using (var g = Graphics.FromImage(fullBmp)) {
        if (includePopups) {
          SetForegroundWindow(hWnd);
          System.Threading.Thread.Sleep(150);
          g.CopyFromScreen(r.Left, r.Top, 0, 0, new Size(fullW, fullH), CopyPixelOperation.SourceCopy);
        } else {
          IntPtr hdc = g.GetHdc();
          bool ok = PrintWindow(hWnd, hdc, 2);
          g.ReleaseHdc(hdc);
          if (!ok || IsMostlyBlack(fullBmp)) {
            SetForegroundWindow(hWnd);
            System.Threading.Thread.Sleep(180);
            g.CopyFromScreen(r.Left, r.Top, 0, 0, new Size(fullW, fullH), CopyPixelOperation.SourceCopy);
          }
        }
      }

      Rectangle cropRect = new Rectangle(0, 0, fullW, fullH);
      if (region == "viewport_area") {
        cropRect = new Rectangle((int)(fullW * 0.30), (int)(fullH * 0.32), (int)(fullW * 0.68), (int)(fullH * 0.66));
      } else if (region == "explorer_area") {
        cropRect = new Rectangle((int)(fullW * 0.74), (int)(fullH * 0.12), (int)(fullW * 0.25), (int)(fullH * 0.82));
      } else if (region == "output_area") {
        cropRect = new Rectangle(0, (int)(fullH * 0.72), fullW, (int)(fullH * 0.25));
      }
      cropRect.Intersect(new Rectangle(0, 0, fullW, fullH));
      if (cropRect.Width < 16 || cropRect.Height < 16) cropRect = new Rectangle(0, 0, fullW, fullH);

      using (var cropped = fullBmp.Clone(cropRect, PixelFormat.Format24bppRgb)) {
        Bitmap outputBmp = cropped;
        Bitmap scaled = null;
        if (maxWidth > 0 && cropped.Width > maxWidth) {
          int targetH = Math.Max(1, (int)Math.Round(cropped.Height * (maxWidth / (double)cropped.Width)));
          scaled = new Bitmap(maxWidth, targetH, PixelFormat.Format24bppRgb);
          using (var sg = Graphics.FromImage(scaled)) {
            sg.InterpolationMode = InterpolationMode.HighQualityBicubic;
            sg.DrawImage(cropped, 0, 0, maxWidth, targetH);
          }
          outputBmp = scaled;
        }
        try {
          using (var ms = new MemoryStream()) {
            outputBmp.Save(ms, ImageFormat.Png);
            string b64 = Convert.ToBase64String(ms.ToArray());
            string title = GetWindowTitle(hWnd).Replace("\\\\", "\\\\\\\\").Replace("\\"", "\\\\\\"");
            return String.Format(
              "{{\\"width\\":{0},\\"height\\":{1},\\"fullWidth\\":{2},\\"fullHeight\\":{3},\\"title\\":\\"{4}\\",\\"base64Png\\":\\"{5}\\"}}",
              outputBmp.Width, outputBmp.Height, fullW, fullH, title, b64
            );
          }
        } finally {
          if (scaled != null) scaled.Dispose();
        }
      }
    }
  }

  public static bool FocusStudio(string windowTarget) {
    IntPtr hWnd = FindStudioWindow(windowTarget);
    if (hWnd == IntPtr.Zero) return false;
    if (IsIconic(hWnd)) ShowWindow(hWnd, 9);
    return SetForegroundWindow(hWnd);
  }
}
`;

function getHelperScriptPath() {
  const dir = path.join(os.tmpdir(), 'rosight-win32');
  fs.mkdirSync(dir, { recursive: true });
  const srcHash8 = crypto.createHash('sha256').update(WIN32_CAPTURE_CSHARP).digest('hex').slice(0, 8);
  const dllPath = path.join(dir, `RoSightWin32-${srcHash8}.dll`);
  const psDll = dllPath.replace(/'/g, "''");
  const scriptBody = [
    'param([string]$Mode = "capture", [string]$Region = "full", [int]$MaxWidth = 1440, [int]$IncludePopups = 0, [string]$WindowTarget = "auto")',
    `$dll = '${psDll}'`,
    'if (Test-Path $dll) {',
    '  Add-Type -Path $dll -ErrorAction Stop',
    '} else {',
    `  $src = @'\n${WIN32_CAPTURE_CSHARP}\n'@`,
    '  $tmpDll = "$dll.$PID.tmp.dll"',
    '  try {',
    '    Add-Type -TypeDefinition $src -ReferencedAssemblies System.Drawing,System.Windows.Forms -OutputAssembly $tmpDll -ErrorAction Stop',
    '    Move-Item -Path $tmpDll -Destination $dll -Force -ErrorAction SilentlyContinue',
    '  } catch {',
    '    if (Test-Path $tmpDll) { Remove-Item $tmpDll -Force -ErrorAction SilentlyContinue }',
    '  }',
    '  if (Test-Path $dll) { Add-Type -Path $dll -ErrorAction Stop }',
    '  else { Add-Type -TypeDefinition $src -ReferencedAssemblies System.Drawing,System.Windows.Forms -ErrorAction Stop }',
    '}',
    'if ($Mode -eq "capture") { [RoSightWin32]::CaptureStudio($Region, $MaxWidth, ($IncludePopups -ne 0), $WindowTarget) }',
    'elseif ($Mode -eq "list_windows") { [RoSightWin32]::ListStudioWindows() }',
    'elseif ($Mode -eq "focus") { $ok = [RoSightWin32]::FocusStudio($WindowTarget); Write-Output $ok }',
  ].join('\n');
  const hash8 = crypto.createHash('sha256').update(scriptBody).digest('hex').slice(0, 8);
  const scriptPath = path.join(dir, `RoSightCapture-${hash8}.ps1`);
  if (!fs.existsSync(scriptPath) || fs.readFileSync(scriptPath, 'utf8') !== scriptBody) {
    fs.writeFileSync(scriptPath, scriptBody, 'utf8');
  }
  return scriptPath;
}

export function findRobloxStudioExe() {
  if (process.platform !== 'win32') {
    return null;
  }
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const versionsDir = path.join(localAppData, 'Roblox', 'Versions');
  if (!fs.existsSync(versionsDir)) {
    return null;
  }
  const entries = fs
    .readdirSync(versionsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => {
      const exe = path.join(versionsDir, d.name, 'RobloxStudioBeta.exe');
      if (!fs.existsSync(exe)) return null;
      const stat = fs.statSync(exe);
      return { exe, mtimeMs: stat.mtimeMs };
    })
    .filter(Boolean)
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  return entries.length > 0 ? entries[0].exe : null;
}

export function getRobloxPluginsDir() {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return path.join(localAppData, 'Roblox', 'Plugins');
}

export async function captureStudioWindow({ region = 'full', maxWidth = 1440, includePopups = false, windowTarget = 'auto', saveToPath } = {}) {
  if (process.platform !== 'win32') {
    throw new Error('Win32 Studio window capture is currently supported on Windows.');
  }
  const psScript = getHelperScriptPath();
  const { stdout, stderr } = await execFileAsync(
    'powershell.exe',
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      psScript,
      '-Mode',
      'capture',
      '-Region',
      region,
      '-MaxWidth',
      String(maxWidth),
      '-IncludePopups',
      includePopups ? '1' : '0',
      '-WindowTarget',
      String(windowTarget || 'auto'),
    ],
    { maxBuffer: 25 * 1024 * 1024, timeout: 25_000 }
  );
  const raw = stdout.trim();
  if (!raw) {
    throw new Error(`Studio window capture produced empty output. ${stderr || ''}`.trim());
  }
  const parsed = JSON.parse(raw);
  if (saveToPath && parsed.base64Png) {
    const abs = path.resolve(saveToPath);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, Buffer.from(parsed.base64Png, 'base64'));
    parsed.savedPath = abs;
  }
  return parsed;
}

export async function listStudioWindows() {
  if (process.platform !== 'win32') {
    return [];
  }
  const psScript = getHelperScriptPath();
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psScript, '-Mode', 'list_windows'],
    { timeout: 25_000 }
  );
  return JSON.parse(stdout.trim() || '[]');
}

export async function focusStudioWindow(windowTarget = 'auto') {
  if (process.platform !== 'win32') {
    return false;
  }
  const psScript = getHelperScriptPath();
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', psScript, '-Mode', 'focus', '-WindowTarget', String(windowTarget || 'auto')],
    { timeout: 8000 }
  );
  return stdout.trim().toLowerCase() === 'true';
}

export async function launchOrFocusStudio({ placePath, focusOnly = false, desktopIndex } = {}) {
  if (focusOnly) {
    if (typeof desktopIndex === 'number' && desktopIndex >= 1) {
      const { virtualDesktopAction } = await import('./desktop-input.mjs');
      await virtualDesktopAction({ action: 'switch', desktopIndex });
    }
    const focused = await focusStudioWindow();
    return { action: 'focus', focused, desktopIndex: desktopIndex || null };
  }

  if (typeof desktopIndex === 'number' && desktopIndex >= 1) {
    const { virtualDesktopAction } = await import('./desktop-input.mjs');
    await virtualDesktopAction({ action: 'switch', desktopIndex });
  }

  const exe = findRobloxStudioExe();
  if (!exe) {
    throw new Error('RobloxStudioBeta.exe was not found in %LOCALAPPDATA%\\Roblox\\Versions.');
  }

  const args = [];
  if (placePath) {
    const absPlace = path.resolve(placePath);
    if (!fs.existsSync(absPlace)) {
      throw new Error(`Place file does not exist: ${absPlace}`);
    }
    args.push(absPlace);
  }

  const child = spawn(exe, args, {
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
  });
  child.unref();

  return {
    action: 'launch',
    pid: child.pid,
    executable: exe,
    placePath: placePath ? path.resolve(placePath) : null,
    desktopIndex: desktopIndex || null,
  };
}
