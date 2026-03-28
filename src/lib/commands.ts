import { invoke } from "@tauri-apps/api/core";
import type {
  ExcelPreview,
  ExportRequest,
  FillRequest,
  FillResult,
  ParsedSheet,
  ScanResult,
  SimilarityResult,
  TemplateConfig,
} from "@/types";

export async function parseExcelPreview(
  filePath: string,
  sheetName?: string,
  maxRows?: number
): Promise<ExcelPreview> {
  return invoke("parse_excel_preview", {
    filePath,
    sheetName: sheetName ?? null,
    maxRows: maxRows ?? null,
  });
}

export async function parseExcelFull(
  filePath: string,
  headerRow: number,
  sheetName?: string
): Promise<ParsedSheet[]> {
  return invoke("parse_excel_full", {
    filePath,
    headerRow,
    sheetName: sheetName ?? null,
  });
}

export async function computeSimilarity(
  standardHeaders: string[],
  userHeaders: string[]
): Promise<SimilarityResult> {
  return invoke("compute_similarity", {
    standardHeaders,
    userHeaders,
  });
}

export async function exportXlsx(request: ExportRequest): Promise<string> {
  return invoke("export_xlsx", { request });
}

export async function saveConfig(config: TemplateConfig): Promise<void> {
  return invoke("save_config", { config });
}

export async function loadConfig(name: string): Promise<TemplateConfig | null> {
  return invoke("load_config", { name });
}

export async function listConfigs(): Promise<TemplateConfig[]> {
  return invoke("list_configs");
}

export async function deleteConfig(name: string): Promise<void> {
  return invoke("delete_config", { name });
}

export async function openDataDir(): Promise<string> {
  return invoke("open_data_dir");
}

// ─── Template Fill commands ──────────────────────────────────────

export async function scanTemplatePlaceholders(
  filePath: string,
  sheetName?: string
): Promise<ScanResult> {
  return invoke("scan_template_placeholders", {
    filePath,
    sheetName: sheetName ?? null,
  });
}

export async function fillTemplate(request: FillRequest): Promise<FillResult> {
  return invoke("fill_template", { request });
}

// ─── Example files ───────────────────────────────────────────────

export interface ExampleFiles {
  ledger_path: string;
  template_path: string;
}

export async function generateExampleFiles(): Promise<ExampleFiles> {
  return invoke("generate_example_files");
}

// ─── Ledger upload ───────────────────────────────────────────────

export async function readLedgerAsTsv(
  filePath: string,
  sheetName?: string
): Promise<string> {
  return invoke("read_ledger_as_tsv", {
    filePath,
    sheetName: sheetName ?? null,
  });
}
