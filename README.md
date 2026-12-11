# Local RTL Markdown Viewer

A lightweight, zero-dependency local Markdown viewer for Windows built specifically for mixed **Hebrew/Arabic (RTL) + English (LTR)** technical documentation — and **specifically optimized for Google Antigravity generated Markdown files and artifacts**.

Opens `.md` files instantaneously in your default browser without launching a heavy IDE, and automatically shuts itself down 1 minute after the last tab is closed.

<div dir="rtl">

## בעברית — מציג Markdown מקומי קל משקל ל-Windows

מציג `.md` מקומי, מהיר וללא תלויות (`node_modules`), שפותח ומוטב במיוחד עבור **קבצי ה-Markdown והתוצרים של Google Antigravity** (ובכלל למסמכים טכניים המשלבים עברית ואנגלית):

* **עברית / RTL חכמה אוטומטית** לכל פסקה, כותרת, רשימה וטבלה (בלי שמונחי קוד באנגלית יהפכו את השורה), כולל מתג החלפה מהיר `אוטו / RTL / LTR`.
* **תמיכה מלאה בפורמט התוצרים של Antigravity:** התראות GitHub (`[!NOTE]`, `[!TIP]`, `[!WARNING]` וכו'), תרשימי **Mermaid**, נוסחאות **KaTeX**, קישורים מקומיים בין קבצי `.md` (`file:///` ויחסיים) ותמונות מקומיות.
* **גישה מהירה לתוצרי Antigravity:** דף הבית מציג אוטומטית את קבצי ה-`.md` האחרונים מתיקיית ה-Artifacts של Antigravity.
* **100% אופליין (אפס תלות ברשת):** כל הספריות והפונטים (Marked, Highlight.js, KaTeX, Mermaid, DOMPurify) ארוזים מקומית — אפס בקשות CDN או Google Fonts. Mermaid נטען בעצלנות רק כשיש תרשים במסמך.
* **קל משקל במיוחד:** עולה רק בלחיצה על קובץ, מרענן אוטומטית בעת עריכה (Live Reload), ונכבה אוטומטית דקה אחרי סגירת הלשונית האחרונה.
* **תואם Windows 11 Smart App Control** ללא הרשאות מנהל.

</div>

## Features

- **Smart Per-Block RTL/LTR Detection:** Automatically detects direction per paragraph, heading, list, table, and alert while ignoring inline code identifiers — plus a manual **Auto / RTL / LTR** toggle.
- **Always-LTR Code Blocks:** Syntax highlighting (Highlight.js), language badge, and one-click Copy button.
- **Rich Markdown Support:**
  - GitHub Flavored Markdown (tables, task lists, strikethrough)
  - GitHub-style Alerts (`> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]`, `> [!CAUTION]`)
  - **Mermaid** diagrams (synced with Light/Dark theme)
  - **KaTeX** math (`$...$`, `$$...$$`, `\(...\)`, `\[...\]`)
- **Local Links & Images:** Clickable links to other `.md` files (`file:///`, absolute Windows paths, relative `./` & `../` paths) and local embedded images.
- **Live Reload:** Automatically refreshes when the file changes on disk (SSE + `fs.watch`).
- **100% Offline:** All libraries and math fonts (`marked`, `highlight.js`, `katex`, `mermaid`, `DOMPurify`) are bundled locally in `public/vendor/` — zero external CDN or Google Fonts requests. Mermaid is lazy-loaded only when a document contains a diagram.
- **Ultra-Lightweight:** Zero `npm` dependencies, starts on demand in ~0.2s, auto-exits 1 minute after the last viewer tab is closed.
- **Windows Integration:** Right-click context menu (**"פתח ב-MD Viewer"**) and "Open With" registration using Microsoft-signed `wscript.exe` (no admin privileges required, compatible with Windows 11 Smart App Control).

## Requirements

- Windows 10 / 11
- [Node.js](https://nodejs.org/) v18+

## Installation (Windows)

```powershell
git clone https://github.com/amichayfrid-cell/local-rtl-md-viewer.git
cd local-rtl-md-viewer
powershell -ExecutionPolicy Bypass -File .\install-windows.ps1
```

### Usage

- **Right-click** any `.md` file -> **פתח ב-MD Viewer** (on Windows 11: *Show more options* or `Shift + Right-click`).
- **Set as default for double-click (optional):** Right-click a `.md` file -> **Open with** -> **Choose another app** -> select **MD Viewer** (or *Microsoft Windows Based Script Host*) -> **Always**.
- **Home / Recent files:** Open `http://127.0.0.1:4789/` while the viewer is running (or drag & drop any `.md` file directly onto the window).

### Uninstall Windows Integration

```powershell
powershell -ExecutionPolicy Bypass -File .\uninstall-windows.ps1
```

## License

MIT
