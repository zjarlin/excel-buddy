# Excel Buddy

A desktop application for consolidating multiple Excel files with similar but inconsistent headers into a standardized template. Built with **Tauri 2 + React + TypeScript + shadcn/ui**.

## Features

- **Template Setup** — Import a standard Excel file, visually preview rows, and click to select the header row
- **Batch Import** — Import multiple `.xlsx` files at once; supports multi-sheet workbooks and merged cell expansion
- **Intelligent Header Matching** — Exact matching + Jaro-Winkler fuzzy similarity with user-selectable candidates
- **Extra Column Policies** — Enrich template, discard, or bind as metadata for columns not in the template
- **Data Origin Tracking** — Every row records its source workbook and sheet name
- **XLSX Export** — Export consolidated data as a new `.xlsx` file
- **Persistent Config** — Template configuration is saved locally and restored on next launch

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Desktop Shell | Tauri 2 |
| Frontend | React 19, TypeScript, Vite 7 |
| UI | shadcn/ui, TailwindCSS v4, Lucide Icons |
| State | Zustand |
| Backend (Rust) | calamine (Excel reading), rust_xlsxwriter (Excel writing), strsim (fuzzy matching) |
| Plugins | tauri-plugin-dialog, tauri-plugin-store |

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) ≥ 18
- [Rust](https://www.rust-lang.org/tools/install) ≥ 1.70
- [Tauri CLI](https://v2.tauri.app/start/prerequisites/)

### Install & Run

```bash
npm install
npm run tauri dev
```

### Build for Production

```bash
npm run tauri build
```

## Project Structure

```
src/                          # Frontend (React + TypeScript)
├── components/
│   ├── ui/                   # shadcn/ui base components
│   ├── TemplateSetup.tsx     # Step 1: template file & header selection
│   ├── FileImport.tsx        # Step 2: batch file import
│   ├── ColumnMapping.tsx     # Step 3: header matching & extra column policy
│   └── ResultPreview.tsx     # Step 4: preview & export
├── lib/
│   ├── commands.ts           # Tauri invoke wrappers
│   └── utils.ts              # Utility functions
├── store/
│   └── useAppStore.ts        # Zustand global state
├── types/
│   └── index.ts              # TypeScript interfaces
├── App.tsx                   # Main app with stepper navigation
└── main.tsx                  # Entry point

src-tauri/                    # Backend (Rust)
├── src/
│   ├── commands/
│   │   ├── excel.rs          # Excel parse/export commands
│   │   ├── similarity.rs     # Header similarity computation
│   │   └── config.rs         # Template config persistence
│   ├── models.rs             # Shared data structures
│   ├── lib.rs                # Tauri plugin & command registration
│   └── main.rs               # Entry point
└── Cargo.toml
```

## Workflow

1. **模板设置** — Open a standard Excel file, select sheet, click the header row
2. **导入文件** — Open one or more Excel files to consolidate
3. **表头匹配** — Review auto-matched headers, adjust fuzzy matches, set extra column policies
4. **预览导出** — Preview merged data table and export to `.xlsx`
