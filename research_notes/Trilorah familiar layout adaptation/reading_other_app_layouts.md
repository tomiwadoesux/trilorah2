# Reading another desktop app's on-screen layout (Windows 11 primary, macOS secondary) — feasibility as of November 2026

Notes on sourcing: web sources were searched/fetched on 2026-11-30. Items marked **[local]** are primary evidence from read-only inspection of the apps installed on the owner's Windows 11 PC on 2026-11-30 (file listings, version resources, settings files; no app was launched and no live UIA/HWND probe was run). Items marked **[not re-fetched]** cite well-known documentation URLs that were not opened in this session; the report writer should treat the claim as standard platform knowledge with a URL to verify, not as a freshly verified quote.

## 1. Windows: what HWND enumeration and UI Automation expose, per UI toolkit

### Takeaway
HWND enumeration only reveals panel rectangles for toolkits that give each control its own window (classic Win32, WinForms, Delphi VCL); WPF, Qt, Chromium/Electron, WinUI, Flutter and Delphi FireMonkey draw the whole UI into one (or very few) top-level HWNDs, so for those the only structural source is UI Automation, whose completeness depends on what the app's toolkit and developers chose to expose. UIA gives a control tree with BoundingRectangle, ControlType, Name and AutomationId, but "panel" semantics (which pane is the schedule, which is preview) usually have to be inferred from names/ids/class names that vendors can rename at any release.

### Cited Findings
- EnumWindows/EnumChildWindows + GetWindowRect + GetClassName return, for each HWND, its screen rectangle and window class name; they know nothing about content drawn inside an HWND. — [EnumChildWindows, Microsoft Learn](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-enumchildwindows) [not re-fetched]
- WPF renders through DirectX into a single top-level HWND per window; individual WPF elements do not have HWNDs. — [WPF and Win32 Interoperation, Microsoft Learn](https://learn.microsoft.com/en-us/dotnet/desktop/wpf/advanced/wpf-and-win32-interoperation) [not re-fetched]
- UI Automation and MSAA are not fully compatible; MSAA exposes less information than UIA. — [UI Automation and Active Accessibility, Microsoft Learn](https://learn.microsoft.com/en-gb/windows/win32/winauto/uiauto-msaa)
- Qt: Qt exposes its widgets via QAccessibleInterface and supports UI Automation on Windows (macOS Accessibility on macOS, AT-SPI on Linux). Qt "already implements accessibility for its own widgets"; custom-painted widgets need their own interface implementation. The accessible tree "is often a mirror of the hierarchy of QWidgets". — [Qt accessibility for QWidget apps](https://doc.qt.io/QT-6/accessible-qwidget.html); [QAccessible class](https://doc.qt.io/qt-6/qaccessible.html)
- Qt's Windows backend was changed (2024 commit) to use the UI Automation API directly rather than custom wrapper code. — [qwindowsuiaaccessibility.cpp source](https://qt-project.org/doc/d7/d16/qwindowsuiaaccessibility_8cpp_source.html)
- Chromium/Electron: for performance, Chromium does not build the accessibility tree until it detects assistive technology or is explicitly enabled. On Windows it detects AT by firing EVENT_SYSTEM_ALERT with custom object id 1 and watching for a WM_GETOBJECT for that id. — [Chromium Accessibility Overview](https://chromium.googlesource.com/chromium/src/+/HEAD/docs/accessibility/overview.md)
- Native UIA support in Chromium on Windows is on by default since Chrome 138 (previously behind a flag; older builds exposed MSAA/IA2 with UIA going through Microsoft's proxy). — [Native UI Automation for Windows in Chromium, Chrome for Developers](https://developer.chrome.com/blog/windows-uia-support-update)
- Electron apps "automatically enable accessibility features in the presence of assistive technology"; the app itself can force it with `app.setAccessibilitySupportEnabled(true)` (after `ready`), and Electron warns the accessibility tree "can significantly affect the performance of your app. It should not be enabled by default." On macOS a third-party tool can switch it on from outside by setting the `AXManualAccessibility` attribute on the app's AX element. — [Electron accessibility tutorial](https://electronjs.org/docs/latest/tutorial/accessibility)
- Delphi VCL: historically "the VCL itself does not natively implement any support for MSAA" (developers handle WM_GETOBJECT manually). A Delphi forum thread quotes the Delphi 13 changelog as the first VCL integration of UI Automation interfaces. — [Stack Overflow archive: creating accessible UI components in Delphi](https://kiwix.lema.org/stackoverflow.com_en_all_2023-11/questions/16320914/creating-accessible-ui-components-in-delphi); [DelphiPraxis: UIAutomation in Delphi 13](https://en.delphipraxis.net/topic/14495-uiautomation-in-delphi-13) (forum quote; not confirmed against an Embarcadero primary page)
- Delphi FireMonkey (FMX): accessibility is based on MSAA on Windows and the macOS accessibility protocol on Mac; built-in coverage is a limited control set (current docs list TButton and TSpeedButton), and custom controls must implement IFMXAccessibility themselves. — [FireMonkey Accessibility Package, Embarcadero DocWiki](https://docwiki.embarcadero.com/RADStudio/Athens/en/FireMonkey_Accessibility_Package)
- Third-party VCL suites vary: DevExpress states its form classes support UIA interfaces and its accessibility roadmap continues through 2026. — [DevExpress VCL accessibility support](https://docs.devexpress.com/VCL/405004/ExpressCrossPlatformLibrary/accessibility-support)
- WPF, WinForms: UIA providers are built into the frameworks (WPF via AutomationPeer; AutomationId normally equals the x:Name / control Name). — [UI Automation Overview, Microsoft Learn](https://learn.microsoft.com/en-us/dotnet/framework/ui-automation/ui-automation-overview) [not re-fetched]

### Inferences
- Toolkit matrix for "can I get panel rectangles?":
  - Win32 / WinForms / Delphi VCL: child HWNDs exist; EnumChildWindows gives a rectangle and class name per control (VCL class names are the Delphi class, e.g. `TPanel`, `TSplitter`, or vendor-specific `T…` names). UIA also works via the default HWND proxies, giving at least a Pane per HWND. Class names are usually the best "which panel is this" key because proxied Names are often empty.
  - WPF: one HWND (class `HwndWrapper[...]`); UIA tree is rich for standard controls, but pure layout containers (Grid, Border, StackPanel) have no automation peer, so a "panel" only appears if it is a control (DockingPane, TabItem, ListBox, GroupBox, UserControl with a peer). Third-party suites (Telerik, DevExpress) generally ship peers for docking panes.
  - Qt Widgets: one native HWND per top-level window by default (child widgets are "alien", no HWND); UIA tree mirrors the QWidget hierarchy, so QDockWidgets and QSplitter children show up with bounding rectangles. objectName is not guaranteed to surface as AutomationId (see Gaps).
  - Electron/Chromium: a top-level `Chrome_WidgetWin_1` plus a `Chrome_RenderWidgetHostHWND`; the DOM-derived tree only exists once accessibility is activated. A UIA client connecting does trigger Chromium's detection on Windows in practice, but timing is asynchronous and the tree is DOM/ARIA semantics (divs without roles are pruned), so "panels" appear only where the app author used landmarks/roles/labels.
  - FireMonkey, Flutter, GPU-drawn/custom canvases (video previews, slide grids): a single HWND and little or nothing in UIA; effectively opaque without screenshots.
- UIA BoundingRectangle is in physical screen pixels; an Electron consumer must be per-monitor-DPI aware (Electron is) and convert to DIPs with `screen.screenToDipRect`, or geometry will be off on scaled displays.
- Live inspection only reflects the layout while the other app is open, un-minimised and on the current desktop; offscreen/minimised windows report IsOffscreen or degenerate rectangles.

### Gaps
- No live probe (Inspect.exe / Accessibility Insights / EnumChildWindows) was run against EasyWorship, ProPresenter or MediaShout in this session, so the actual tree depth, Names, AutomationIds and class names of their panels are unverified. This is the single most valuable follow-up: 30 minutes with Accessibility Insights on the owner's PC would settle it for all four installed apps.
- Whether Qt 5.15/PyQt5 (OpenLP's Qt) maps QObject::objectName to UIA AutomationId was not confirmed from a primary source.
- WinUI 3, Flutter and Avalonia specifics were not researched with sources this session. (Standard knowledge: WinUI 3 and Avalonia implement UIA providers with a single HWND; Flutter exposes a semantics tree via MSAA/UIA only when semantics are enabled. Treat as unverified.)
- Exact scope of Delphi 13's VCL UIA integration is unconfirmed from Embarcadero primary docs.

## 2. Which UI toolkit is each target app built with?

### Takeaway
Local file evidence confirms ProPresenter (Windows) is WPF on .NET 9, MediaShout 7 is WPF on .NET Framework with Telerik controls, and OpenLP is Python 3.11 + PyQt5; EasyWorship is a 32-bit Delphi application per the vendor's own job posting; FreeShow is Electron + Svelte. Proclaim and VideoPsalm remain unverified.

### Cited Findings
- **EasyWorship — Delphi (high confidence; VCL vs FMX unresolved).** EasyWorship's careers page lists "Desktop application development using Embarcadero Delphi" for the core EasyWorship product, asks for 10+ years of Delphi, and "prefers Delphi FMX experience". — [EasyWorship careers](https://downloads.easyworship.com/careers)
- **[local]** EasyWorship 7.4.2.12 (Softouch Development, Inc.) is installed under `C:\Program Files (x86)\Softouch\` (32-bit), ships `EasyWorship.exe` (27 MB monolithic exe, consistent with a statically linked Delphi binary), `EasyWorshipHelper.exe`, hook DLLs (`sdHookDX.32/64.dll`, `ezwHookpp.32/64.exe`), FFmpeg, NDI, `d3dx9_43.dll`, `sqlite3.dll`, and `WebView2Loader.dll`. No .NET or Qt runtime files. — local inspection, `C:\Program Files (x86)\Softouch`
- **ProPresenter (Windows) — WPF / C# on .NET (high confidence).** A Renewed Vision Windows Software Engineer listing asks for candidates "deeply familiar with C# and WPF applications"; the Windows Engineering Manager posting describes the Windows team as sitting "alongside the shared native core that powers ProPresenter across platforms". — [Windows Software Engineer listing](https://www.remoterocketship.com/company/renewedvision/jobs/windows-software-engineer-georgia-remote/); [Windows Engineering Manager, Greenhouse](https://job-boards.greenhouse.io/renewedvision/jobs/5394863008)
- **[local]** ProPresenter 22.0.1.2 on this PC: `ProPresenter.runtimeconfig.json` targets `net9.0` with `Microsoft.WindowsDesktop.App 9.0.0`; the folder contains `ReactiveProperty.WPF.dll`, `System.Reactive.Wpf.dll`, `SharpVectors.*.Wpf.dll`, `WpfScreenHelper.dll`, `Microsoft.Xaml.Behaviors.dll`, `Microsoft.Web.WebView2.Wpf.dll`, plus native helper executables ("ProPresenter Helper - Workspaces.exe" 47 MB, "- Network.exe" 34 MB, "- Crash Recovery", "- Snapshots"). — local inspection, `C:\Program Files\Renewed Vision`
- **ProPresenter (macOS) — native AppKit/SwiftUI (medium confidence).** A Renewed Vision LinkedIn post refers to "macOS (SwiftUI/AppKit) or Windows (WPF/C#) app development". — [Renewed Vision on LinkedIn](https://www.linkedin.com/company/renewed-vision)
- ProPresenter 7 was announced as rewritten from the ground up for platform parity, 64-bit on both platforms. — [Renewed Vision blog](https://renewedvision.com/blog/propresenter-7-from-renewed-vision-now-available)
- Versioning: a third-party guide says the active 2026 release line is 21.x and ProPresenter 7.x is legacy; the copy installed locally is 22.0.1.2 **[local]**, so "ProPresenter 7" is no longer the current product name/version. — [propresenter7.com guide](https://propresenter7.com/) (third-party)
- **MediaShout 7 — C# / .NET Framework WPF with Telerik UI for WPF (high confidence).** A product-history article says MediaShout 7 "was built in the newer C# language using .NET framework". — [Church Visuals: The Stability of MediaShout 7](https://churchvisuals.com/article/the-stability-of-mediashout7)
- **[local]** `C:\Program Files\MediaShout` contains `MediaShout 7.exe` with a `MediaShout 7.exe.config` (.NET Framework convention) and `Telerik.Windows.Controls.dll`, `.Navigation`, `.RibbonView`, `.Diagrams`, `.ImageEditor`, `.RichTextBoxUI`, `Telerik.Windows.Themes.*` (Telerik UI for WPF assembly names) and `WebView2Loader.dll`. — local inspection
- **OpenLP — Python + PyQt5 (confirmed).** **[local]** `C:\Program Files\OpenLP\_internal\` contains `python311.dll` and `PyQt5\QtCore.pyd`, `QtGui.pyd`, `QtWidgets.pyd` (PyInstaller bundle). Source is GPLv3 on GitLab. — local inspection; [OpenLP mainwindow.py](https://gitlab.com/openlp/openlp/-/raw/master/openlp/core/ui/mainwindow.py)
- **FreeShow — Electron + Svelte/TypeScript (confirmed).** — [ChurchApps/FreeShow on GitHub](https://github.com/ChurchApps/FreeShow)
- **Proclaim (Faithlife/Logos) — unverified.** A third-party listing reports the Mac app's runtime as "cef" (Chromium Embedded). No vendor statement found. — [Desktop Insights: Proclaim](https://desktopinsights.com/apps/proclaim) (third-party, low confidence)

### Inferences
- EasyWorship 7's main UI is most likely VCL (32-bit, Windows-only v7, long product lineage) — in which case child HWNDs exist and EnumChildWindows would return panel rectangles — but the job post's FMX preference means newer UI (or the announced Mac version, per vendor marketing) may be FireMonkey, which would be a single opaque HWND. This must be settled by a live probe.
- ProPresenter-Windows and MediaShout 7 are both WPF, so HWND enumeration is useless for them and UIA is the live route. Telerik UI for WPF has automation peers for most controls, which improves the odds for MediaShout.
- ProPresenter's "shared native core" plus WPF shell means custom-drawn areas (slide grid, previews) may be hosted render surfaces with thin UIA coverage even though the surrounding chrome is standard WPF.
- FreeShow as Electron means its accessibility tree is off until an AT/UIA client attaches; being open source, its layout state can be read from its own config files more reliably than from UIA.

### Gaps
- VideoPsalm's toolkit: no source found (search returned nothing). Unverified.
- Proclaim on Windows: `%LOCALAPPDATA%\Proclaim` and `%LOCALAPPDATA%\Faithlife` exist on this PC **[local]** but their contents were not inspected (the probe timed out). Long-standing belief is C#/WPF on Windows with a shared .NET core; unverified here.
- EasyWorship VCL vs FMX not determined. EasyWorship for Mac (vendor marketing mentions Mac and Windows) toolkit unknown.
- ProPresenter's Mac toolkit rests on a single LinkedIn search snippet.
- MediaShout "2026" naming appears on the vendor's system-requirements page ([MediaShout support](https://support.mediashout.com/554803-System-Requirements-for-MediaShout-2026)); whether it changed toolkit from MediaShout 7 is unknown.

## 3. macOS: Accessibility API (AXUIElement), TCC permissions, ScreenCaptureKit

### Takeaway
On macOS the only structural route is the Accessibility API, which requires the user to grant the app Accessibility permission in System Settings and is not available to sandboxed (Mac App Store) apps; screenshots require the separate Screen Recording permission, which since macOS 15 Sequoia re-prompts periodically.

### Cited Findings
- Apple DTS states the Accessibility APIs are not supported in sandboxed apps (listed under functionality incompatible with App Sandbox); developers report `AXIsProcessTrusted` always returning false and no prompt appearing when sandboxed. — [Apple Developer Forums: Accessibility permission in sandboxed app](https://developer.apple.com/forums/thread/707680); [Apple Developer Forums thread 810677](https://developer.apple.com/forums/thread/810677)
- Even with TCC Accessibility granted, developers report AX calls sporadically returning no data or `.cannotComplete`. — [Apple Developer Forums thread 703188](https://developer.apple.com/forums/thread/703188); [thread 794253](https://developer.apple.com/forums/thread/794253)
- Electron apps on macOS expose their tree to third parties only after `AXManualAccessibility` is set on the application element (VoiceOver uses `AXEnhancedUserInterface`). — [Electron accessibility tutorial](https://electronjs.org/docs/latest/tutorial/accessibility)
- Qt maps QAccessible to macOS Accessibility; FireMonkey uses the macOS accessibility protocol with limited control coverage. — [QAccessible](https://doc.qt.io/qt-6/qaccessible.html); [FireMonkey Accessibility Package](https://docwiki.embarcadero.com/RADStudio/Athens/en/FireMonkey_Accessibility_Package)
- macOS 15 Sequoia introduced recurring Screen Recording re-authorisation prompts (weekly in early betas, monthly at release); developers told 9to5Mac the prompt applies to ScreenCaptureKit users too (including `SCScreenshotManager`); 15.1 reduced the frequency for regularly used apps. Apple's release notes say deprecated APIs such as `CGWindowListCreateImage` and `CGDisplayStream` trigger system alerts and advise migrating to ScreenCaptureKit. — [9to5Mac, Aug 2024](https://9to5mac.com/2024/08/14/macos-sequoia-screen-recording-prompt-monthly/); [9to5Mac, Oct 2024](https://9to5mac.com/2024/10/07/macos-sequoia-screen-recording-popups/)
- Screen2AX (2025) exists precisely because macOS accessibility metadata is often missing or poor: it reconstructs an accessibility tree from a screenshot and reports 77% F1 on tree reconstruction across a dataset of 112 macOS apps. — [Screen2AX, arXiv 2507.16704](https://arxiv.org/abs/2507.16704)

### Inferences
- AXUIElement exposes, per element, role (`AXRole`, e.g. AXSplitGroup, AXScrollArea, AXGroup), `AXPosition`, `AXSize`, `AXTitle`/`AXIdentifier` and children; AppKit apps (ProPresenter Mac) are usually well covered, with `AXSplitGroup` giving pane rectangles directly. SwiftUI coverage is generally good but identifiers are developer-optional. (Standard platform knowledge; [AXUIElement.h reference](https://developer.apple.com/documentation/applicationservices/axuielement_h) [not re-fetched].)
- Trilorah on macOS would have to be distributed outside the Mac App Store (Developer ID + notarisation) to use AX, and the user must manually toggle Trilorah on under Privacy & Security > Accessibility — a heavy, scary-sounding grant ("control your computer") for a one-off layout import.
- macOS 26 behaviour for the screen-recording re-prompt was not checked; assume it persists.

### Gaps
- No Apple primary doc was fetched for AXUIElement attribute names or for the current (macOS 26) TCC prompt cadence.
- No test of what ProPresenter-Mac actually exposes via AX.

## 4. How an Electron/Node app can call these APIs, and which libraries are maintained in 2026

### Takeaway
The lowest-risk production route on Windows is a small signed native helper (N-API addon or a bundled helper .exe using the COM UIA API / FlaUI) rather than a general automation npm package; koffi is the actively maintained FFI choice for plain Win32 calls, while node-ffi-napi, node-window-manager and the public nut.js packages are stale or no longer freely published.

### Cited Findings
- koffi: latest version 3.3.8 published mid-November 2026, about ten 3.3.x releases Sept–Nov 2026; maintenance rated "sustainable" by Snyk but effectively single-maintainer. — [koffi on npm](https://www.npmjs.com/package/koffi); [Snyk: koffi](https://security.snyk.io/package/npm/koffi)
- node-window-manager: latest version 2.2.4; Socket.dev snapshot says last release was "a year ago" (snapshot age unknown; the package has had long release gaps). It wraps top-level window enumeration/bounds, not child controls or UIA. — [Socket.dev: node-window-manager](https://socket.dev/npm/package/node-window-manager); [package.json 2.2.4](https://cdn.jsdelivr.net/npm/node-window-manager@2.2.4/package.json)
- nut.js: the original author removed the public packages from npm; prebuilt packages now require a paid subscription token (source remains open). Community fork `@nut-tree-fork/nut-js` exists on npm but its latest release was ~11 months before the snapshot seen. — [nut.js fork note, GitHub](https://github.com/Wyii/nut.js); [@nut-tree-fork/nut-js versions](https://packages.ecosyste.ms/registries/npmjs.org/packages/@nut-tree-fork%2Fnut-js/versions)
- Electron: `desktopCapturer.getSources({types:['window']})` returns per-window sources with thumbnails for screenshots; `app.setAccessibilitySupportEnabled` concerns Electron's own tree only. — [Electron desktopCapturer docs](https://www.electronjs.org/docs/latest/api/desktop-capturer) [not re-fetched]; [Electron accessibility tutorial](https://electronjs.org/docs/latest/tutorial/accessibility)
- Managed UIA from PowerShell: `System.Windows.Automation` (UIAutomationClient/UIAutomationTypes assemblies) ships with .NET Framework on every Windows 11 machine and can be loaded from Windows PowerShell 5.1 with `Add-Type -AssemblyName UIAutomationClient`. — [System.Windows.Automation namespace, Microsoft Learn](https://learn.microsoft.com/en-us/dotnet/api/system.windows.automation) [not re-fetched]
- Developer/inspection tools: Accessibility Insights for Windows and Inspect.exe (Windows SDK) show the live UIA tree with BoundingRectangle; FlaUI (.NET wrapper over UIA2/UIA3, with FlaUInspect) and pywinauto (Python, `win32` and `uia` backends) are the common scripting wrappers. — [Accessibility Insights](https://accessibilityinsights.io/docs/windows/overview/) [not re-fetched]; [FlaUI on GitHub](https://github.com/FlaUI/FlaUI) [not re-fetched]; [pywinauto on GitHub](https://github.com/pywinauto/pywinauto) [not re-fetched]

### Inferences
- Option ranking for Trilorah (Electron):
  1. **Spawned helper process** (small C#/.NET or C++ exe shipped in resources, or Windows PowerShell 5.1 + `System.Windows.Automation`) that walks the UIA tree of one target process and prints JSON of `{controlType, name, automationId, className, rect}`. Keeps COM/UIA out of Electron's main process (UIA calls can block for seconds on unresponsive targets), is easy to time-box and kill. A spawned PowerShell with an inline script is the cheapest prototype but is the pattern most likely to trip AV heuristics (see section 5); a signed helper exe is the shippable form.
  2. **N-API C++ addon** calling `IUIAutomation` directly: fastest, but must run off the main thread (worker/utility process), needs per-arch prebuilds and rebuilds per Electron ABI.
  3. **koffi** for the flat Win32 part (EnumWindows, EnumChildWindows, GetWindowRect, GetClassNameW, GetWindowThreadProcessId): works well and needs no compiler; koffi is not a comfortable way to drive COM vtables, so UIA through koffi is possible but awkward.
  4. node-window-manager / nut.js: only top-level window bounds (and, for nut.js, input + screen capture); they do not solve panel discovery.
- For macOS the equivalent is a small Swift/ObjC helper or N-API addon calling `AXUIElementCopyAttributeValue`; there is no maintained general-purpose npm package for walking AX trees that this research verified.

### Gaps
- node-ffi-napi's 2026 status was not retrieved (search returned nothing); it is widely regarded as unmaintained and broken on recent Node/Electron ABIs — unverified here.
- Current release dates for FlaUI and pywinauto were not checked; neither is a runtime dependency candidate for an Electron app anyway (dev-time tools).
- No npm package wrapping Windows UIA for Node was evaluated.

## 5. Privilege, integrity, antivirus, signing and store-sandbox limits

### Takeaway
A normal (medium-integrity) Trilorah can inspect normal apps but not an elevated one; crossing that boundary needs a `uiAccess="true"` manifest, a trusted code signature, installation in a secure location and still does not reach admin windows unless Trilorah itself was launched by an administrator. The Mac App Store sandbox rules out AX entirely.

### Cited Findings
- To use UIAccess an application must be Authenticode-signed, carry a manifest with the uiAccess flag, and be installed in a location writable only by administrators (e.g. Program Files). — [Security Considerations for Assistive Technologies, Microsoft Learn](https://learn.microsoft.com/windows/win32/winauto/uiauto-securityoverview)
- "An application that has UIAccess in the manifest and is launched by a user who is not in the administrators group, starts as 'medium+' IL and cannot access elevated UI"; UIAccess alone does not cross the integrity boundary. — [Security Considerations for Assistive Technologies, Microsoft Learn](https://learn.microsoft.com/windows/win32/winauto/uiauto-securityoverview)
- The UIAccess signature must chain to a certificate trusted by the local machine root store (self-signed generally fails); Project Zero's February 2026 write-up on Windows Administrator Protection discusses UIAccess as an attack surface. — [Google Project Zero: Windows Administrator Protection](https://projectzero.google/2026/02/windows-administrator-protection.html)
- Policy "Only elevate UIAccess applications that are installed in secure locations" governs the install-path requirement. — [Microsoft Learn security policy](https://learn.microsoft.com/pt-br/windows/security/threat-protection/security-policy-settings/user-account-control-only-elevate-uiaccess-applications-that-are-installed-in-secure-locations)
- Renewed Vision documents that ProPresenter on Windows needs access to a folder that is by default only accessible to an Administrator account, with the fix being to grant Full Control on the RenewedVision folder — evidence that some church PCs end up running presentation software "as administrator" as a workaround. — [Renewed Vision: Opening ProPresenter 7 on Windows from a Non-Admin User](https://support.renewedvision.com/hc/en-us/articles/360044825753-Opening-ProPresenter-7-on-Windows-from-a-Non-Admin-User)
- macOS: Accessibility APIs are incompatible with App Sandbox, hence with Mac App Store distribution. — [Apple Developer Forums](https://developer.apple.com/forums/thread/707680)

### Inferences
- If the user runs EasyWorship/ProPresenter elevated ("Run as administrator" is a common support-forum fix), a non-elevated Trilorah gets nothing from UIA and only limited data from HWND APIs (GetWindowRect and GetClassName still work across integrity levels; messages and UIA provider access are blocked by UIPI). Trilorah should detect this (OpenProcess/`GetTokenInformation` failure or empty tree) and fall back to config files or a screenshot.
- Shipping `uiAccess="true"` is disproportionate for a layout-import feature: it requires an EV/OV-signed binary in Program Files (per-user installs under %LOCALAPPDATA%, the electron-builder NSIS default, do not qualify) and puts the app in the same class as screen readers and remote-control tools.
- Microsoft Store: an MSIX full-trust (`runFullTrust`) desktop app can call UIA and EnumWindows as usual; a pure AppContainer app cannot inspect other processes. (Standard knowledge, not sourced this session.)
- AV/EDR: enumerating windows and reading UIA trees is normal assistive-technology behaviour and is not, by itself, a known SmartScreen trigger. The realistic risk signals are an unsigned or low-reputation helper exe, spawning `powershell.exe` with an inline/encoded script from an Electron app, injecting hooks, or capturing other apps' windows — heuristics commonly associated with infostealers/RATs. Mitigation: sign the helper with the same certificate as the app, no encoded PowerShell, read-only, one-shot, user-initiated.

### Gaps
- No vendor or Microsoft source was found that documents Defender/SmartScreen heuristics for cross-process UIA or window enumeration; the AV point above is inference, not a cited fact.
- Windows 11 "Administrator Protection" (2025–2026) changes how elevated sessions are isolated; its effect on UIA across the boundary was not researched beyond the Project Zero reference.

## 6. Alternative to live inspection: reading the other app's saved layout/settings from disk or registry

### Takeaway
Reading saved settings is the most robust and least intrusive mechanism for at least EasyWorship and OpenLP: both persist splitter/panel state in plain, per-user, unprivileged locations that can be read while the app is closed. ProPresenter and MediaShout persistence formats were located only partially.

### Cited Findings
- **EasyWorship [local]:** `%APPDATA%\Softouch\Easyworship.v7\Settings\WindowSettings.ini` (651 bytes, plain INI) on this PC contains: `[Main_Window]` with `Left/Top/Width/Height`, `Window_State`, `Monitor_Num`, `Primary`, `DeviceID`; `[Editor_Window]` likewise; and splitter sections `[SplitterPanel_Main_0] Percent=0.7083 PopupSize=200`, `[SplitterPanel_LiveAndPreview_1] Percent=0.4003`, `[SplitterPanel_Scripture_1] Percent=0.4469`; plus `[ContiguousSelector] ShowText/UserZoom` and `[ScheduleSelector] UserZoom`. — local inspection, 2026-11-30
- EasyWorship's own support article tells users to reset window problems by renaming `WindowSettings.ini` in the Softouch > EasyWorship.v8 (or v7) > Settings folder, confirming the file is the authoritative window-layout store for v7 and v8. — [EasyWorship support article](https://support.easyworship.com/support/solutions/articles/24000020132)
- EasyWorship's blog points users at `%programdata%\Softouch\EasyWorship.v7` for these files; **conflict:** on this PC the ProgramData Settings folder holds only `HotKeys.2.ini`, `RemoteControlSettings.ini` and `.db` files, and `WindowSettings.ini` is under the roaming `%APPDATA%` profile instead **[local]**. — [EasyWorship blog: Common EasyWorship files](https://easyworship.com/blog/common-easyworship-files-you-want-to-know-about)
- **OpenLP (source):** `save_settings()` in `openlp/core/ui/mainwindow.py` writes `user interface/main window position` (`self.pos()`), `user interface/main window state` (`QMainWindow.saveState()`), `user interface/main window geometry` (`saveGeometry()`), `user interface/live splitter geometry`, `user interface/preview splitter geometry` and `user interface/main window splitter geometry` (each `QSplitter.saveState()`); `load_settings()` restores them. Dock widgets are `media_manager_dock`, `service_manager_dock`, `theme_manager_dock`, `projector_manager_dock`; `user interface/lock panel` stores the lock flag. — [OpenLP mainwindow.py, GitLab](https://gitlab.com/openlp/openlp/-/raw/master/openlp/core/ui/mainwindow.py)
- OpenLP's settings class subclasses `QSettings`. — [openlp-core mailing list](https://lists.launchpad.net/openlp-core/msg15943.html)
- **OpenLP [local]:** on Windows the QSettings store is the registry at `HKCU\Software\OpenLP\OpenLP\` with a `user interface` subkey. On this PC that key currently holds only string values `lock panel=true`, `is preset layout=false`, `show library`, `show service`, `show themes`, `show projectors`, `preview panel`, `live panel` (all `true`) — the geometry/state byte-array values named in the source were **not present** in this install. Data directory is `%APPDATA%\openlp\data` and contains a dated `.conf` settings export. — local inspection, 2026-11-30
- **ProPresenter [local]:** `%APPDATA%\RenewedVision\ProPresenter\Preferences\` holds `AppPreferences.proPref`, `DisplayPreferences.proPref`, `EditorPreferences.proPref`, etc. (plain text `Key=value;` lines — e.g. `IsFirstLaunch=false; LastVersion=22.0.369099010.1; ServerEnabledFlags=[...]`) and a SQLite `Settings.db`; `%APPDATA%\RenewedVision\ProPresenter\Workspaces\` holds `registry-v1.sqlite3` and per-workspace GUID folders. — local inspection, 2026-11-30
- Renewed Vision documents `%appdata%/RenewedVision/ProPresenter/LocalWorkspaces` (v20+), `Documents\ProPresenter` as the default library location, and logs under `%localappdata%\RenewedVision\ProPresenter\`. — [Renewed Vision: Uninstalling ProPresenter on Windows](https://support.renewedvision.com/hc/en-us/articles/360041345074-Uninstalling-ProPresenter-on-Windows)
- **MediaShout 7 [local]:** `%APPDATA%\MediaShout\MediaShout 7\` contains template folders (each with `scriptModel.json`) and `application.log`; no window/docking layout file was identified there in the first three directory levels. — local inspection, 2026-11-30
- Qt's saved main-window state is an opaque, version-tagged binary blob; forum discussion notes there is no documented format. — [Qt Forum: format of QMainWindow::saveState() data](https://forum.qt.io/post/254866)

### Inferences
- EasyWorship 7's operator window is a fixed arrangement divided by named splitters, so three `Percent` values plus the main window rectangle are enough to reconstruct where Schedule / Preview / Live / Resources sit — no live inspection needed. Which splitter index maps to which on-screen divider (e.g. `Main_0` = top area vs resource area at ~71%) needs one empirical check: drag each splitter and diff the file.
- The INI is written when EasyWorship exits (typical Delphi behaviour, unverified), so it reflects the layout as of last close — which is exactly what a "make Trilorah look like what I'm used to" import wants, and it works with EasyWorship closed (consistent with the owner's "close apps" working style).
- OpenLP: the visibility booleans (`show library`, `show service`, `show themes`, `show projectors`, `preview panel`, `live panel`) are trivially readable and already answer "which panels does the user keep open". Dock positions live inside the opaque `main window state` blob; decoding it without Qt means reverse-engineering QMainWindow's private stream format (fragile across Qt versions). Practical alternatives: (a) infer dock areas via live UIA rectangles, or (b) ship nothing and use OpenLP's well-known default (library left, service/themes right, preview/live centre) adjusted by the visibility flags. The splitter blobs (QSplitter::saveState) are simpler (a short QDataStream of sizes) and plausibly decodable.
- The absence of geometry/state values in this PC's registry suggests either OpenLP was never closed normally in this install, or the installed build stores them differently from master; do not assume the keys exist.
- ProPresenter's layout (it has user-toggleable panes and view modes rather than free docking) is probably in `Settings.db` or the `.proPref` files, but this was not confirmed; the files are per-user readable, and the SQLite DB may be locked/WAL-mode while ProPresenter runs.
- Reading these files requires no special permission on Windows (same user profile), no elevation, and leaves no footprint in the other app — far lower AV/legal/UX risk than live inspection. Formats are undocumented and can change between versions (EasyWorship v7 vs v8 folder names already differ), so each reader needs version detection and a graceful "couldn't read, here's the default layout for that app" fallback.

### Gaps
- ProPresenter: `Settings.db` schema and whether pane sizes/visibility are stored there were not inspected (SQLite not opened). Mac location (`~/Library/Application Support/RenewedVision/ProPresenter` or `~/Documents/ProPresenter`) not verified.
- MediaShout 7: no layout persistence file found; `MediaShout 7.exe.config`, `%ProgramData%\MediaShout`, `%LOCALAPPDATA%` and .NET `user.config` locations were not successfully inspected (probe timed out). Whether MediaShout 7's panels are even user-rearrangeable (Telerik RadDocking was not among the DLLs matched) is unknown.
- EasyWorship v8's `WindowSettings.ini` keys were not seen (only v7 is installed); the support article implies the same filename.
- Proclaim, VideoPsalm, FreeShow settings files not researched (FreeShow is open source and stores JSON config under its Electron userData; not verified here).
- OpenLP on macOS stores QSettings in a plist under `~/Library/Preferences` (standard Qt behaviour; not verified for OpenLP).

## 7. Fallback: screenshot + vision-model segmentation of the other app's window

### Takeaway
Capturing another app's window is technically easy on Windows (no permission prompt) and gated by Screen Recording permission on macOS; turning the image into reliable named panel rectangles is the weak link — published screen-parsing models are tuned for small interactive elements and report modest accuracy on dense professional desktop UIs, so vision should be a last-resort assist, not the primary mechanism.

### Cited Findings
- Windows.Graphics.Capture draws a coloured border around captured windows; `GraphicsCaptureSession.IsBorderRequired = false` removes it only after consent via `GraphicsCaptureAccess.RequestAccessAsync(Borderless)` (user prompt); available from Windows 10 build 20348 / Windows 11. If the user denies, the property set is ignored. — [GraphicsCaptureSession.IsBorderRequired, Microsoft Learn](https://learn.microsoft.com/en-us/uwp/api/windows.graphics.capture.graphicscapturesession.isborderrequired)
- Legacy BitBlt capture avoids the border but returns blank/black for some GPU-composited windows. — [OBS forum thread](https://obsproject.com/forum/threads/yellow-border.162264/)
- OmniParser V2 (Microsoft, Feb 2025): fine-tuned YOLOv8 interactable-element detector + Florence-2 captioner; paired with GPT-4o it scores 39.6 average on ScreenSpot-Pro (high-resolution professional desktop apps with tiny targets), described as state of the art at release; 60% lower latency than V1. — [Microsoft Research: OmniParser V2](https://www.microsoft.com/en-us/research/articles/omniparser-v2-turning-any-llm-into-a-computer-use-agent); [OmniParser v2.0 model card](https://huggingface.co/microsoft/omniparser-v2.0)
- Screen2AX (2025) generates a hierarchical accessibility tree from a single macOS screenshot (element detection + grouping), reports 77% F1 on full-tree reconstruction and claims to beat OmniParser V2 on ScreenSpot; trained on 112 macOS apps. — [Screen2AX, arXiv 2507.16704](https://arxiv.org/abs/2507.16704)
- Ferret-UI (Apple, 2024) is a multimodal LLM for referring/grounding on mobile UI screens, not desktop. — [Ferret-UI, arXiv 2404.05719](https://arxiv.org/pdf/2404.05719.pdf)
- Apple's "Screen Parsing" work frames the task as reverse-engineering a UI hierarchy (containers/groups, not just leaf elements) from a screenshot. — [Apple ML Research: Screen Parsing](https://machinelearning.apple.com/research/screen-parsing)
- macOS screenshots of other apps require Screen Recording permission, with periodic re-prompts since Sequoia. — [9to5Mac](https://9to5mac.com/2024/08/14/macos-sequoia-screen-recording-prompt-monthly/)

### Inferences
- Capture options from Electron on Windows: `desktopCapturer` window source (uses Windows.Graphics.Capture under the hood in current Chromium; brief border flash possible), a helper using `PrintWindow(hwnd, hdc, PW_RENDERFULLCONTENT)` (works for most DWM-composited windows including WPF, even when occluded, not when minimised), or WGC directly. None needs elevation; none works on an elevated window from a medium-IL process via PrintWindow, though WGC/desktop duplication can still see it.
- The reported numbers (≈40% grounding on ScreenSpot-Pro; 77% F1 tree reconstruction in Screen2AX's own evaluation) are for locating small interactive elements or full trees. Trilorah's task is coarser — find 4–8 large rectangular regions and label them (schedule, preview, live, library) — which is easier than those benchmarks, but no published benchmark measures "panel-level segmentation of presentation software", so reliability is unproven. A general multimodal LLM given the screenshot plus a closed vocabulary of panel names is likely the most practical approach; classical CV (long straight divider lines / splitter detection) can supply pixel-accurate boundaries that LLM-estimated boxes lack.
- Costs: sending a screenshot of the user's service (song lyrics, sermon notes, possibly copyrighted media or personal data) to a cloud model has privacy implications that reading an INI file does not; a local detector (OmniParser/YOLO weights) adds hundreds of MB and a Python/ONNX runtime to an Electron app.
- Best use of vision in this product: a dev-time tool to author per-app layout templates, or a user-confirmed "does this look right?" step — not an unattended runtime dependency.

### Gaps
- ScreenAI (Google) was not retrieved; no figures cited.
- No 2026 benchmark of frontier multimodal models on panel/region segmentation of desktop apps was found.
- `PrintWindow`/`PW_RENDERFULLCONTENT` and Electron `desktopCapturer` behaviour were not re-verified against docs this session.

## 8. Legal / ToS considerations (factual summary, not legal advice)

### Takeaway
US case law gives little copyright protection to the functional arrangement of a user interface, and both US and EU law contain interoperability-oriented allowances, but each vendor's EULA and trade-dress/branding considerations were not reviewed and should be checked by counsel before shipping a feature that reads competitors' files or mimics their layouts by name.

### Cited Findings
- Lotus v. Borland (1st Cir. 1995): the Lotus 1-2-3 menu command hierarchy is an uncopyrightable "method of operation" under 17 U.S.C. § 102(b) — "the means by which a person operates something". — [Lotus v. Borland overview](https://www.wikipedia.com/wiki/Lotus_v._Borland); [opinion text](https://digital-law-online.info/cases/34PQ2D1014.htm)
- Apple v. Microsoft (9th Cir. 1994, 35 F.3d 1435): after filtering out licensed and unprotectable elements, Apple's GUI got only thin protection, so infringement required "virtual identity"; the court avoided a broad "look and feel" ruling. — [Apple Computer, Inc. v. Microsoft Corp.](https://en.wikipedia.org/wiki/Apple_Computer,_Inc._v._Microsoft_Corp.)
- 17 U.S.C. § 1201(f) permits circumvention of technical protection measures for the sole purpose of achieving interoperability of an independently created program, under conditions. — [17 U.S.C. § 1201, Cornell LII](https://www.law.cornell.edu/uscode/text/17/1201) [not re-fetched]
- EU Software Directive 2009/24/EC Art. 5(3): a lawful user may "observe, study or test the functioning of the program" to determine underlying ideas while performing permitted acts; Art. 6 covers decompilation for interoperability; Art. 8 voids contrary contract terms for these rights. — [Directive 2009/24/EC, EUR-Lex](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32009L0024) [not re-fetched]

### Inferences
- Reading plain, unencrypted settings files that the user owns on their own machine, with the user's consent, involves no circumvention and no copying of the vendor's code; the main residual exposure is contractual (EULA clauses on reverse engineering or automated access) rather than copyright.
- A generic arrangement of panes (schedule left, preview/live right, library bottom) is functional layout of the kind Lotus and Apple v. Microsoft treat as weakly protected or unprotected; copying icons, artwork, exact visual styling or using competitors' names/logos in the UI ("EasyWorship mode") raises separate trademark/trade-dress questions that those cases do not settle.
- The Supreme Court affirmed Lotus by an equally divided vote (1996), so it is binding only in the First Circuit; this is standard knowledge not confirmed by a fetched source this session.

### Gaps
- No EULA/ToS text for EasyWorship, ProPresenter, MediaShout or Proclaim was retrieved; whether any prohibits automated inspection, interoperability tooling or reading its data files is unknown.
- No UK/Nigeria/other-jurisdiction analysis; no trade-dress case law on software UIs was researched.

## Cross-cutting summary for the decision

### Takeaway
Feasible, in descending order of robustness: (1) read saved layout files/registry (proven locally for EasyWorship; partially for OpenLP); (2) live UIA walk through a signed helper for WPF/Qt apps (ProPresenter, MediaShout, OpenLP), HWND enumeration for Delphi VCL (EasyWorship, if VCL); (3) screenshot + vision as an authoring aid. All three are per-app, per-version adapters rather than one general mechanism.

### Cited Findings
- EasyWorship persists main-window rectangle and three splitter percentages in a plain INI in the user profile. — local inspection [local]; [EasyWorship support article](https://support.easyworship.com/support/solutions/articles/24000020132)
- ProPresenter-Windows and MediaShout 7 are WPF (single HWND; UIA is the only live route). — local inspection [local]; [Renewed Vision job listing](https://www.remoterocketship.com/company/renewedvision/jobs/windows-software-engineer-georgia-remote/)
- Elevated targets are unreachable by UIA from a normal process, and UIAccess does not fix that for non-admin launches. — [Microsoft Learn](https://learn.microsoft.com/windows/win32/winauto/uiauto-securityoverview)
- macOS AX is unavailable in the App Sandbox. — [Apple Developer Forums](https://developer.apple.com/forums/thread/707680)

### Inferences
- Because these apps mostly have fixed pane arrangements with adjustable splitters (not free-form docking; OpenLP is the exception), a hand-authored layout template per app plus a few numbers read from disk (splitter ratios, panel visibility) captures nearly everything a "familiar layout" feature needs. General-purpose live inspection adds risk (permissions, AV optics, version fragility) for marginal extra fidelity.
- A cheap next step that would retire most uncertainty: with each installed app open on the owner's PC, record the UIA tree in Accessibility Insights and the child-HWND list (Spy++/EnumChildWindows), and diff settings files before/after dragging each splitter.

### Gaps
- Everything in section 1 about what each specific target app exposes live is unverified until that probe is run.
