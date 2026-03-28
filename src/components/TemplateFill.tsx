import { useState, useMemo, useEffect } from "react";
import { TemplateFillGuide } from "@/components/TemplateFillGuide";
import { open } from "@tauri-apps/plugin-dialog";
import {
  FileSpreadsheet,
  ClipboardPaste,
  Download,
  Loader2,
  Check,
  AlertCircle,
  Eye,
  ChevronLeft,
  ChevronRight as ChevronRightIcon,
  ChevronRight,
  FolderOpen,
  Plus,
  X,
  Rows3,
  KeyRound,
  Info,
  BookOpen,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useTemplateFillStore } from "@/store/useTemplateFillStore";
import type { ParsedRecord } from "@/store/useTemplateFillStore";
import type { MergedRegion } from "@/types";
import {
  scanTemplatePlaceholders,
  fillTemplate,
  readLedgerAsTsv,
} from "@/lib/commands";
import { cn } from "@/lib/utils";

// ─── Step definitions ─────────────────────────────────────────────

const steps = [
  { label: "选择模板", icon: FileSpreadsheet, description: "导入含占位符的模板" },
  { label: "粘贴数据", icon: ClipboardPaste, description: "统一表格粘贴" },
  { label: "预览与导出", icon: Download, description: "填充预览 · 导出" },
];

// ─── Main component ───────────────────────────────────────────────

export function TemplateFill() {
  const store = useTemplateFillStore();
  const [showGuide, setShowGuide] = useState(false);

  const renderStep = () => {
    switch (store.currentStep) {
      case 0:
        return <StepSelectTemplate />;
      case 1:
        return <StepImportData />;
      case 2:
        return <StepPreviewExport />;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Guide overlay */}
      {showGuide && <TemplateFillGuide onClose={() => setShowGuide(false)} />}

      {/* Stepper + Guide button */}
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          className="gap-1.5 text-muted-foreground mr-1 shrink-0"
          onClick={() => setShowGuide(true)}
        >
          <BookOpen className="h-4 w-4" />
          <span className="hidden sm:inline">使用说明</span>
        </Button>
        {steps.map((step, idx) => {
          const Icon = step.icon;
          const isActive = idx === store.currentStep;
          const isCompleted = idx < store.currentStep;
          const isClickable = idx <= store.currentStep;

          return (
            <div key={idx} className="flex items-center flex-1">
              <button
                onClick={() => isClickable && store.setStep(idx)}
                disabled={!isClickable}
                className={cn(
                  "flex items-center gap-2 px-3 py-2 rounded-lg transition-colors text-left",
                  isActive && "bg-primary/10 text-primary",
                  isCompleted && "text-green-700 hover:bg-green-50 cursor-pointer",
                  !isActive && !isCompleted && "text-muted-foreground cursor-not-allowed"
                )}
              >
                <div
                  className={cn(
                    "flex items-center justify-center h-7 w-7 rounded-full border-2 transition-colors",
                    isActive && "border-primary bg-primary text-white",
                    isCompleted && "border-green-600 bg-green-600 text-white",
                    !isActive && !isCompleted && "border-muted-foreground/30"
                  )}
                >
                  {isCompleted ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Icon className="h-3.5 w-3.5" />
                  )}
                </div>

                <div className="hidden sm:block">
                  <p className="text-xs font-medium">{step.label}</p>
                  <p className="text-[10px] text-muted-foreground">{step.description}</p>
                </div>
              </button>
              {idx < steps.length - 1 && (
                <div
                  className={cn(
                    "flex-1 h-px mx-2",
                    isCompleted ? "bg-green-500" : "bg-border"
                  )}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Error */}
      {store.error && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 text-destructive border border-destructive/20">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <p className="text-sm flex-1">{store.error}</p>
          <button onClick={() => store.setError(null)}>
            <span className="text-xs">✕</span>
          </button>
        </div>
      )}

      {/* Loading */}
      {store.loading && (
        <div className="h-1 bg-primary/20 rounded-full overflow-hidden">
          <div className="h-full bg-primary rounded-full animate-pulse w-2/3" />
        </div>
      )}

      {/* Step content */}
      {renderStep()}
    </div>
  );
}

// ─── Faithful template grid renderer ─────────────────────────────
// Renders the Excel grid with proper rowSpan/colSpan for merged cells.

interface TemplateGridProps {
  rows: string[][];
  mergedRegions: MergedRegion[];
  placeholders?: { row: number; col: number; raw: string }[];
  height?: string;
}

function TemplateGrid({ rows, mergedRegions, placeholders = [], height = "h-[340px]" }: TemplateGridProps) {
  // Build a set of cells that are "hidden" (spanned over by a merge)
  // and a map for the top-left cell of each merge → (rowSpan, colSpan)
  const hiddenCells = useMemo(() => {
    const hidden = new Set<string>();
    const spanMap = new Map<string, { rowSpan: number; colSpan: number }>();
    for (const m of mergedRegions) {
      const rs = m.end_row - m.start_row + 1;
      const cs = m.end_col - m.start_col + 1;
      spanMap.set(`${m.start_row},${m.start_col}`, { rowSpan: rs, colSpan: cs });
      for (let r = m.start_row; r <= m.end_row; r++) {
        for (let c = m.start_col; c <= m.end_col; c++) {
          if (r !== m.start_row || c !== m.start_col) {
            hidden.add(`${r},${c}`);
          }
        }
      }
    }
    return { hidden, spanMap };
  }, [mergedRegions]);

  if (rows.length === 0) return null;

  return (
    <ScrollArea className={cn(height, "rounded-md border")}>
      <div className="min-w-max">
        <table className="w-full text-sm border-collapse">
          <tbody>
            {rows.map((row, rowIdx) => (
              <tr key={rowIdx} className="border-b">
                <td className="px-2 py-1 text-muted-foreground font-mono text-[10px] w-8 text-right border-r bg-muted/30 sticky left-0">
                  {rowIdx + 1}
                </td>
                {row.map((cell, colIdx) => {
                  const key = `${rowIdx},${colIdx}`;
                  if (hiddenCells.hidden.has(key)) return null;

                  const span = hiddenCells.spanMap.get(key);
                  const isPlaceholder = placeholders.some(
                    (p) => p.row === rowIdx && p.col === colIdx
                  );
                  const hasPlaceholderPattern = /\{[^}]+\}/.test(cell);

                  return (
                    <td
                      key={colIdx}
                      rowSpan={span?.rowSpan}
                      colSpan={span?.colSpan}
                      className={cn(
                        "px-2 py-1 border border-border/40 whitespace-nowrap max-w-[240px] truncate text-xs",
                        (isPlaceholder || hasPlaceholderPattern) && "font-semibold text-primary bg-primary/5",
                        span && "align-top"
                      )}
                    >
                      {cell || <span className="text-muted-foreground/20">　</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ScrollArea>
  );
}

// ─── Step 1: Select Template ──────────────────────────────────────

function StepSelectTemplate() {
  const store = useTemplateFillStore();
  const [manualField, setManualField] = useState("");

  const handleSelectTemplate = async () => {
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "Excel", extensions: ["xlsx"] }],
      });
      if (!selected) return;

      const path = typeof selected === "string" ? selected : selected;
      store.setLoading(true);
      store.setError(null);

      const result = await scanTemplatePlaceholders(path);
      const fileName = path.split("/").pop() ?? path.split("\\").pop() ?? path;

      store.setTemplate({
        path,
        fileName,
        sheetNames: result.sheet_names,
        selectedSheet: result.current_sheet,
        previewRows: result.preview_rows,
        mergedRegions: result.merged_regions,
        placeholders: result.placeholders,
        uniqueFields: result.unique_fields,
      });
    } catch (e) {
      store.setError(String(e));
    } finally {
      store.setLoading(false);
    }
  };

  const handleSheetChange = async (sheet: string) => {
    try {
      store.setLoading(true);
      store.setError(null);
      const result = await scanTemplatePlaceholders(store.templatePath, sheet);
      store.updateScan({
        previewRows: result.preview_rows,
        mergedRegions: result.merged_regions,
        placeholders: result.placeholders,
        uniqueFields: result.unique_fields,
        currentSheet: result.current_sheet,
      });
    } catch (e) {
      store.setError(String(e));
    } finally {
      store.setLoading(false);
    }
  };

  const handleAddManualField = () => {
    const field = manualField.trim();
    if (!field) return;
    const raw = field.startsWith("{") ? field : `{${field}}`;
    const inner = raw.slice(1, -1).trim();
    const isCollection = inner.startsWith(".");
    const collPath = isCollection ? inner.slice(1) : "";
    const collParts = collPath.split(".");
    store.addPlaceholder({
      raw,
      kind: isCollection ? "Collection" : "Single",
      collection_name: isCollection ? collParts[0] : null,
      field_path: isCollection ? collParts.slice(1).join(".") : inner,
      row: -1,
      col: -1,
    });
    setManualField("");
  };

  // Separate single vs collection placeholders
  const singleFields = store.uniqueFields.filter((f) => !f.startsWith("{."));
  const collectionFields = store.uniqueFields.filter((f) => f.startsWith("{."));

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4">
        <Button onClick={handleSelectTemplate} variant="outline" className="gap-2">
          <FileSpreadsheet className="h-4 w-4" />
          选择模板文件
        </Button>
        {store.templateFileName && (
          <span className="text-sm text-muted-foreground">{store.templateFileName}</span>
        )}
      </div>

      {/* Sheet tabs */}
      {store.sheetNames.length > 1 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-medium">工作表:</span>
          {store.sheetNames.map((name) => (
            <Badge
              key={name}
              variant={name === store.selectedSheet ? "default" : "outline"}
              className="cursor-pointer"
              onClick={() => handleSheetChange(name)}
            >
              {name}
            </Badge>
          ))}
        </div>
      )}

      {/* Placeholder summary */}
      {store.templatePath && (
        <div className="space-y-3">
          <h4 className="text-sm font-semibold">
            占位符 ({store.uniqueFields.length} 个唯一字段, {store.placeholders.length} 处)
          </h4>

          {/* Single fields */}
          {singleFields.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                <KeyRound className="h-3 w-3" /> 一维字段 (上下文)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {singleFields.map((raw) => {
                  const count = store.placeholders.filter((x) => x.raw === raw).length;
                  return (
                    <Badge key={raw} variant="secondary" className="text-xs gap-1 pr-1">
                      {raw}
                      {count > 1 && <span className="text-muted-foreground">×{count}</span>}
                      <button className="ml-0.5 rounded-full hover:bg-foreground/10 p-0.5" onClick={() => store.removePlaceholder(raw)}>
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  );
                })}
              </div>
            </div>
          )}

          {/* Collection fields */}
          {collectionFields.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                <Rows3 className="h-3 w-3" /> 二维字段 (集合列表)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {collectionFields.map((raw) => {
                  const count = store.placeholders.filter((x) => x.raw === raw).length;
                  return (
                    <Badge key={raw} variant="outline" className="text-xs gap-1 pr-1 border-orange-300 text-orange-700">
                      {raw}
                      {count > 1 && <span className="text-muted-foreground">×{count}</span>}
                      <button className="ml-0.5 rounded-full hover:bg-foreground/10 p-0.5" onClick={() => store.removePlaceholder(raw)}>
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  );
                })}
              </div>
            </div>
          )}

          {/* Manual placeholder addition */}
          <div className="flex items-center gap-2">
            <Input
              className="h-8 w-[260px] text-xs"
              placeholder="手动添加, 如 姓名 或 .samples.品种"
              value={manualField}
              onChange={(e) => setManualField(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleAddManualField(); }}
            />
            <Button variant="outline" size="sm" className="gap-1 h-8" disabled={!manualField.trim()} onClick={handleAddManualField}>
              <Plus className="h-3.5 w-3.5" /> 添加
            </Button>
          </div>
        </div>
      )}

      {/* Faithful template preview */}
      {store.previewRows.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-semibold">模板预览 (原始排版)</h4>
          <TemplateGrid
            rows={store.previewRows}
            mergedRegions={store.mergedRegions}
            placeholders={store.placeholders}
            height="h-[300px]"
          />
        </div>
      )}

      {/* Empty state */}
      {!store.templatePath && (
        <div className="flex flex-col items-center justify-center h-[250px] border-2 border-dashed rounded-lg text-muted-foreground">
          <FileSpreadsheet className="h-12 w-12 mb-4 opacity-30" />
          <p className="text-lg font-medium">选择 Excel 模板</p>
          <p className="text-sm">
            单值占位符: {"{字段名}"}　集合占位符: {"{.集合名.字段名}"}
          </p>
        </div>
      )}

      <div className="flex justify-end">
        <Button onClick={() => store.setStep(1)} disabled={!store.templatePath}>
          下一步: 粘贴数据
          <ChevronRight className="h-4 w-4 ml-1" />
        </Button>
      </div>
    </div>
  );
}

// ─── Unified table parser ────────────────────────────────────────
// Parses a single tab-separated table (pasted from Excel clipboard).
//
// Format:
//   Row 1: headers (all column names)
//   Data rows: a row where ALL 1d context columns are non-empty = new record start
//              a row where 1d context columns are empty = continuation row (2d list data)
//
// Detection: which columns are "1d context" vs "2d list"?
//   - Strategy: use template placeholders. Single {field} → 1d, Collection {.xxx.field} → 2d.
//   - If no placeholders available, heuristic: columns that have empty cells below a non-empty
//     start row are 2d; columns that only have values on start rows are 1d.
//   - If ALL columns have values on every row → treat ALL as 1d context (no 2d).

interface UnifiedParseResult {
  headers: string[];
  contextColIndices: number[];
  listColIndices: number[];
  records: ParsedRecord[];
}

function parseUnifiedTable(text: string): UnifiedParseResult {
  const lines = text.split("\n");
  // Filter out completely empty lines at the end only
  while (lines.length > 0 && !lines[lines.length - 1].trim()) lines.pop();
  if (lines.length < 2) return { headers: [], contextColIndices: [], listColIndices: [], records: [] };

  const headers = lines[0].split("\t").map((h) => h.trim());
  const dataRows: string[][] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split("\t").map((c) => c.trim());
    // Pad or truncate to header length
    while (cols.length < headers.length) cols.push("");
    dataRows.push(cols.slice(0, headers.length));
  }

  if (dataRows.length === 0) return { headers, contextColIndices: [], listColIndices: [], records: [] };

  // Determine which columns are 1d vs 2d using empty-cell heuristic.
  // A column that has empty cells in some data rows → it's a 1d context column
  // (only filled on record-start rows). Columns filled on every row → 2d list.
  // Exception: if ALL columns are fully filled → all are 1d (each row = one record).
  let contextColIndices: number[] = [];
  let listColIndices: number[] = [];

  for (let col = 0; col < headers.length; col++) {
    let hasEmpty = false;
    for (let row = 0; row < dataRows.length; row++) {
      if (!dataRows[row][col]) { hasEmpty = true; break; }
    }
    if (hasEmpty) {
      contextColIndices.push(col);
    } else {
      listColIndices.push(col);
    }
  }

  // If ALL columns are fully filled (no empty cells), treat all as 1d context
  // (each row is a separate record, no 2d expansion).
  if (contextColIndices.length === 0) {
    contextColIndices = listColIndices;
    listColIndices = [];
  }

  // If no context columns detected, treat first column as context
  if (contextColIndices.length === 0 && headers.length > 0) {
    contextColIndices = [0];
    listColIndices = listColIndices.filter((i) => i !== 0);
  }

  // Split data rows into records.
  // A "record start" row = first row, OR a row where at least one context column is non-empty.
  const records: ParsedRecord[] = [];
  let currentRecord: ParsedRecord | null = null;

  for (let r = 0; r < dataRows.length; r++) {
    const row = dataRows[r];
    const isRecordStart = r === 0 || contextColIndices.some((ci) => row[ci] !== "");

    if (isRecordStart) {
      // Save previous record
      if (currentRecord) records.push(currentRecord);
      // Start new record
      const context: Record<string, string> = {};
      for (const ci of contextColIndices) {
        context[headers[ci]] = row[ci];
      }
      const listRow: Record<string, string> = {};
      for (const li of listColIndices) {
        listRow[headers[li]] = row[li];
      }
      currentRecord = {
        context,
        listRows: listColIndices.length > 0 ? [listRow] : [],
      };
    } else {
      // Continuation row — only 2d list columns matter
      if (currentRecord && listColIndices.length > 0) {
        const listRow: Record<string, string> = {};
        for (const li of listColIndices) {
          listRow[headers[li]] = row[li];
        }
        currentRecord.listRows.push(listRow);
      }
    }
  }
  if (currentRecord) records.push(currentRecord);

  return { headers, contextColIndices, listColIndices, records };
}

// ─── Step 2: Paste Data ──────────────────────────────────────────
// Single paste area with usage instructions. User pastes a unified table
// from Excel. The system auto-parses into N records with 1d context + 2d list.

function StepImportData() {
  const store = useTemplateFillStore();
  const [pasteText, setPasteText] = useState("");
  const [uploading, setUploading] = useState(false);

  const handleUploadLedger = async () => {
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "Excel", extensions: ["xlsx", "xls"] }],
      });
      if (!selected) return;
      setUploading(true);
      store.setError(null);
      const tsv = await readLedgerAsTsv(typeof selected === "string" ? selected : selected);
      if (tsv) {
        handlePaste(tsv);
      }
    } catch (e) {
      store.setError(String(e));
    } finally {
      setUploading(false);
    }
  };

  const handlePaste = (text: string) => {
    setPasteText(text);
    store.setError(null);

    const result = parseUnifiedTable(text);
    store.setParsedData({
      headers: result.headers,
      contextColIndices: result.contextColIndices,
      listColIndices: result.listColIndices,
      parsedRecords: result.records,
    });
  };

  const { parsedRecords, headers, contextColIndices, listColIndices } = store;
  const hasData = parsedRecords.length > 0;
  const contextHeaders = contextColIndices.map((i) => headers[i]);
  const listHeaders = listColIndices.map((i) => headers[i]);

  return (
    <div className="space-y-5">
      {/* Usage instructions */}
      <div className="p-4 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/20 space-y-3">
        <div className="flex items-start gap-2">
          <Info className="h-4 w-4 text-blue-600 mt-0.5 shrink-0" />
          <div className="text-xs space-y-2">
            <p className="font-semibold text-blue-800 dark:text-blue-300">数据格式说明</p>
            <p>从 Excel 中复制整个数据区域，直接粘贴到下方文本框。格式要求:</p>
            <div className="bg-background/80 rounded p-2 font-mono text-[11px] leading-relaxed border">
              <span className="text-blue-600">一维字段1</span>{"\t"}
              <span className="text-blue-600">一维字段2</span>{"\t"}
              <span className="text-orange-600">二维字段1</span>{"\t"}
              <span className="text-orange-600">二维字段2</span>
              <br />
              <span className="text-blue-600">华耀城1</span>{"\t"}
              <span className="text-blue-600">张三</span>{"\t"}
              <span className="text-orange-600">值1</span>{"\t"}
              <span className="text-orange-600">值2</span>
              <br />
              {"\t\t"}
              <span className="text-orange-600">值3</span>{"\t"}
              <span className="text-orange-600">值4</span>
              <br />
              <span className="text-blue-600">华耀城2</span>{"\t"}
              <span className="text-blue-600">李四</span>{"\t"}
              <span className="text-orange-600">值5</span>{"\t"}
              <span className="text-orange-600">值6</span>
            </div>
            <ul className="space-y-1 text-muted-foreground">
              <li>• <strong className="text-blue-600">一维列</strong> (蓝色): 对应模板 <code>{"{字段名}"}</code>，每条记录填一个值，一条记录 → 一个文件</li>
              <li>• <strong className="text-orange-600">二维列</strong> (橙色): 对应模板 <code>{"{.集合名.字段名}"}</code>，可有多行展开</li>
              <li>• 一维列<strong>全部有值</strong>的行 = 新记录开始；一维列<strong>为空</strong>的行 = 当前记录的续行 (二维数据)</li>
              <li>• 如果模板<strong>只有一维占位符</strong> (无集合)，则每行就是一条独立记录</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Paste area */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h4 className="text-sm font-semibold flex items-center gap-1.5">
              <ClipboardPaste className="h-4 w-4" />
              粘贴数据表格
            </h4>
            <span className="text-[11px] text-muted-foreground">或</span>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 h-7 text-xs"
              onClick={handleUploadLedger}
              disabled={uploading}
            >
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              上传台账 Excel
            </Button>
          </div>
          {hasData && (
            <Badge variant="secondary" className="text-xs">
              {parsedRecords.length} 条记录，{contextHeaders.length} 个一维字段
              {listHeaders.length > 0 && `，${listHeaders.length} 个二维字段`}
            </Badge>
          )}
        </div>
        <textarea
          className="w-full h-[180px] p-3 rounded-md border bg-muted/30 font-mono text-xs resize-none focus:outline-none focus:ring-2 focus:ring-primary/30"
          placeholder={"projectName\tname\t二维字段1\t二维字段2\n华耀城1\t张三1\t值1\t值2\n\t\t值2\t值3\n华耀城2\t张三2\t值3\t值4\n\n从 Excel 直接复制粘贴即可"}
          value={pasteText}
          onChange={(e) => handlePaste(e.target.value)}
        />
      </div>

      {/* Column classification */}
      {headers.length > 0 && (
        <div className="flex flex-wrap gap-1.5 items-center">
          <span className="text-[11px] text-muted-foreground mr-1">列分类:</span>
          {headers.map((h, i) => {
            const isContext = contextColIndices.includes(i);
            return (
              <Badge
                key={i}
                variant={isContext ? "secondary" : "outline"}
                className={cn(
                  "text-[10px]",
                  isContext ? "text-blue-700 border-blue-300" : "text-orange-700 border-orange-300"
                )}
              >
                {isContext ? <KeyRound className="h-2.5 w-2.5 mr-0.5" /> : <Rows3 className="h-2.5 w-2.5 mr-0.5" />}
                {h}
              </Badge>
            );
          })}
        </div>
      )}

      {/* Parsed records preview */}
      {hasData && (
        <div className="space-y-3">
          <h4 className="text-sm font-semibold">
            解析结果: {parsedRecords.length} 条记录 → {parsedRecords.length} 个文件
          </h4>
          <ScrollArea className="h-[260px]">
            <div className="space-y-3 pr-3">
              {parsedRecords.map((rec, idx) => (
                <div key={idx} className="rounded-lg border p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="default" className="text-[10px]">记录 {idx + 1}</Badge>
                    {listHeaders.length > 0 && rec.listRows.length > 0 && (
                      <span className="text-[10px] text-muted-foreground">
                        {rec.listRows.length} 行二维数据
                      </span>
                    )}
                  </div>
                  {/* Context fields */}
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {Object.entries(rec.context).map(([k, v]) => (
                      <span key={k} className="text-[11px]">
                        <span className="text-blue-600 font-medium">{k}</span>
                        <span className="text-muted-foreground mx-0.5">=</span>
                        <span>{v || <span className="text-muted-foreground/50">空</span>}</span>
                      </span>
                    ))}
                  </div>
                  {/* List rows */}
                  {listHeaders.length > 0 && rec.listRows.length > 0 && (
                    <div className="rounded border overflow-hidden">
                      <table className="w-full text-[10px]">
                        <thead>
                          <tr className="bg-orange-50/50 dark:bg-orange-950/20">
                            <th className="px-2 py-0.5 text-left text-muted-foreground w-6">#</th>
                            {listHeaders.map((h) => (
                              <th key={h} className="px-2 py-0.5 text-left text-orange-700 font-medium">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {rec.listRows.map((row, ri) => (
                            <tr key={ri} className="border-t">
                              <td className="px-2 py-0.5 text-muted-foreground">{ri + 1}</td>
                              {listHeaders.map((h) => (
                                <td key={h} className="px-2 py-0.5">{row[h] ?? ""}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>
      )}

      {/* Placeholder match check */}
      {store.uniqueFields.length > 0 && hasData && (
        <div className="p-3 rounded-lg bg-muted/50 text-sm space-y-1">
          <p className="font-medium text-xs text-muted-foreground">占位符匹配检查</p>
          {store.uniqueFields.map((raw) => {
            const inner = raw.slice(1, -1).trim();
            let found = false;
            if (inner.startsWith(".")) {
              const parts = inner.slice(1).split(".");
              const fName = parts.length === 1 ? parts[0] : parts.slice(1).join(".");
              found = listHeaders.includes(fName);
            } else {
              found = contextHeaders.includes(inner);
            }
            return (
              <div key={raw} className="flex items-center gap-2">
                {found ? <Check className="h-3.5 w-3.5 text-green-600" /> : <AlertCircle className="h-3.5 w-3.5 text-yellow-600" />}
                <code className="text-xs">{raw}</code>
                {!found && <span className="text-xs text-yellow-600">未匹配</span>}
              </div>
            );
          })}
        </div>
      )}

      {/* Navigation */}
      <div className="flex justify-between">
        <Button variant="outline" onClick={() => store.setStep(0)}>
          上一步
        </Button>
        <Button onClick={() => store.setStep(2)} disabled={!hasData}>
          下一步: 预览与导出
          <ChevronRight className="h-4 w-4 ml-1" />
        </Button>
      </div>
    </div>
  );
}

// ─── Step 3: Preview & Export ─────────────────────────────────────
// Each ParsedRecord → one fill call with context_json + list_json.

function StepPreviewExport() {
  const store = useTemplateFillStore();
  const [previewTab, setPreviewTab] = useState<"preview" | "template">("preview");
  const [previewData, setPreviewData] = useState<{ rows: string[][]; merges: MergedRegion[] } | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [fileNameField, setFileNameField] = useState("");
  const [previewIndex, setPreviewIndex] = useState(0);

  const { parsedRecords, headers, contextColIndices } = store;
  const recordCount = parsedRecords.length;
  const contextHeaders = contextColIndices.map((i) => headers[i]);

  // Detect collection names from placeholders
  const collectionNames = useMemo(() => {
    const names = new Set<string>();
    for (const p of store.placeholders) {
      if (p.kind === "Collection" && p.collection_name) {
        names.add(p.collection_name);
      }
    }
    return Array.from(names);
  }, [store.placeholders]);

  // Build backend payload for one record
  const buildPayloadForRecord = (rec: ParsedRecord) => {
    const contextJson = JSON.stringify([rec.context]);
    let listJson: string | null = null;
    if (rec.listRows.length > 0) {
      const collMap: Record<string, Record<string, string>[]> = {};
      if (collectionNames.length > 0) {
        // Map list rows to each detected collection name
        for (const cName of collectionNames) {
          collMap[cName] = rec.listRows;
        }
      } else {
        // No collection placeholders in template — use special "_default"
        // key so the backend knows to expand simple {field} placeholders
        collMap["_default"] = rec.listRows;
      }
      listJson = JSON.stringify(collMap);
    }
    return { contextJson, listJson };
  };

  const handlePreview = async (recordIdx: number) => {
    try {
      setLoadingPreview(true);
      store.setError(null);

      if (parsedRecords.length === 0) return;
      const safeIdx = Math.max(0, Math.min(recordIdx, parsedRecords.length - 1));
      const { contextJson, listJson } = buildPayloadForRecord(parsedRecords[safeIdx]);
      const tempDir = store.templatePath.replace(/[^/\\]+$/, "") + ".preview_tmp";

      const result = await fillTemplate({
        template_path: store.templatePath,
        template_sheet: store.selectedSheet || null,
        context_json: contextJson,
        list_json: listJson,
        output_dir: tempDir,
        file_name_field: null,
        record_index: safeIdx,
      });

      if (result.output_paths.length > 0) {
        const scanResult = await scanTemplatePlaceholders(result.output_paths[0]);
        setPreviewData({ rows: scanResult.preview_rows, merges: scanResult.merged_regions });
      }
    } catch (e) {
      store.setError(String(e));
    } finally {
      setLoadingPreview(false);
    }
  };

  useEffect(() => {
    if (recordCount === 0 || !store.templatePath) {
      setPreviewData(null);
      return;
    }

    const idx = Math.min(previewIndex, recordCount - 1);
    if (idx !== previewIndex) {
      setPreviewIndex(idx);
      return;
    }

    handlePreview(idx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordCount, previewIndex, store.templatePath, store.selectedSheet, parsedRecords]);

  const handleExport = async () => {
    try {
      setExporting(true);
      store.setError(null);

      const outputDir = await open({
        directory: true,
        multiple: false,
        title: "选择输出文件夹",
      });
      if (!outputDir) {
        setExporting(false);
        return;
      }

      // Fill each record sequentially
      const allPaths: string[] = [];
      let totalFilled = 0;
      let fieldsPerRecord = 0;

      for (let i = 0; i < parsedRecords.length; i++) {
        const rec = parsedRecords[i];
        const { contextJson, listJson } = buildPayloadForRecord(rec);
        const result = await fillTemplate({
          template_path: store.templatePath,
          template_sheet: store.selectedSheet || null,
          context_json: contextJson,
          list_json: listJson,
          output_dir: outputDir,
          file_name_field: fileNameField || null,
          record_index: i,
        });
        allPaths.push(...result.output_paths);
        totalFilled += result.total_records;
        fieldsPerRecord = Math.max(fieldsPerRecord, result.filled_fields_per_record);
      }

      store.setFillResult({
        output_paths: allPaths,
        total_records: totalFilled,
        filled_fields_per_record: fieldsPerRecord,
      });
    } catch (e) {
      store.setError(String(e));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Actions */}
      <div className="flex items-center justify-between">
        <div className="flex gap-1 p-1 bg-muted rounded-lg">
          <button
            className={cn(
              "px-3 py-1.5 text-sm rounded-md transition-colors",
              previewTab === "preview" ? "bg-background shadow-sm font-medium" : "text-muted-foreground hover:text-foreground"
            )}
            onClick={() => setPreviewTab("preview")}
          >
            填充预览
          </button>
          <button
            className={cn(
              "px-3 py-1.5 text-sm rounded-md transition-colors",
              previewTab === "template" ? "bg-background shadow-sm font-medium" : "text-muted-foreground hover:text-foreground"
            )}
            onClick={() => setPreviewTab("template")}
          >
            原始模板
          </button>
        </div>

        <div className="flex items-center gap-3">
          <Button size="sm" onClick={handleExport} disabled={exporting || recordCount === 0} className="gap-1.5">
            {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {exporting ? "导出中..." : recordCount > 1 ? `批量导出 (${recordCount} 个)` : "导出文件"}
          </Button>
        </div>
      </div>

      {/* File naming field selector */}
      {recordCount > 1 && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/30 border border-dashed">
          <span className="text-xs text-muted-foreground shrink-0">文件命名字段:</span>
          <select className="h-7 px-2 text-xs rounded-md border bg-background" value={fileNameField} onChange={(e) => setFileNameField(e.target.value)}>
            <option value="">序号</option>
            {contextHeaders.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </div>
      )}

      {/* Data summary */}
      <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-sm space-y-1">
        <p>
          <KeyRound className="h-3.5 w-3.5 inline mr-1" />
          <strong>{recordCount}</strong> 条记录 → <strong>{recordCount}</strong> 个文件
        </p>
        {parsedRecords.some((r) => r.listRows.length > 0) && (
          <p>
            <Rows3 className="h-3.5 w-3.5 inline mr-1" />
            含二维展开数据 (最多 <strong>{Math.max(...parsedRecords.map((r) => r.listRows.length))}</strong> 行)
          </p>
        )}
      </div>

      {recordCount > 1 && (
        <div className="flex items-center justify-center gap-3 p-2 rounded-lg border bg-muted/30">
          <Button
            variant="outline"
            size="sm"
            className="h-7 px-2"
            onClick={() => setPreviewIndex((v) => Math.max(0, v - 1))}
            disabled={previewIndex <= 0 || loadingPreview}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-xs text-muted-foreground min-w-[110px] text-center">
            预览记录 {previewIndex + 1} / {recordCount}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="h-7 px-2"
            onClick={() => setPreviewIndex((v) => Math.min(recordCount - 1, v + 1))}
            disabled={previewIndex >= recordCount - 1 || loadingPreview}
          >
            <ChevronRightIcon className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Fill result */}
      {store.fillResult && (
        <div className="space-y-2 p-3 rounded-lg bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800 text-sm">
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 text-green-600" />
            <span>
              填充完成: <strong>{store.fillResult.total_records}</strong> 条,
              每条 <strong>{store.fillResult.filled_fields_per_record}</strong> 个字段
            </span>
          </div>
          {store.fillResult.output_paths.length > 0 && (
            <div className="space-y-1 mt-1">
              <p className="text-xs text-muted-foreground">生成文件:</p>
              <div className="flex flex-wrap gap-1">
                {store.fillResult.output_paths.slice(0, 10).map((p, i) => (
                  <Badge key={i} variant="outline" className="text-[10px]">
                    {p.split("/").pop() ?? p.split("\\").pop() ?? p}
                  </Badge>
                ))}
                {store.fillResult.output_paths.length > 10 && (
                  <Badge variant="outline" className="text-[10px]">...+{store.fillResult.output_paths.length - 10}</Badge>
                )}
              </div>
              <p className="text-[10px] text-muted-foreground mt-1">
                <FolderOpen className="h-3 w-3 inline mr-1" />
                {store.fillResult.output_paths[0]?.replace(/[/\\][^/\\]+$/, "")}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Preview tab */}
      {previewTab === "preview" && (
        <>
          {previewData ? (
            <TemplateGrid rows={previewData.rows} mergedRegions={previewData.merges} height="h-[380px]" />
          ) : (
            <div className="flex flex-col items-center justify-center h-[300px] border-2 border-dashed rounded-lg text-muted-foreground">
              <Eye className="h-12 w-12 mb-4 opacity-30" />
              <p className="text-lg font-medium">正在生成预览...</p>
              <p className="text-sm">保留模板原始排版</p>
            </div>
          )}
        </>
      )}

      {/* Template tab */}
      {previewTab === "template" && (
        <TemplateGrid
          rows={store.previewRows}
          mergedRegions={store.mergedRegions}
          placeholders={store.placeholders}
          height="h-[380px]"
        />
      )}

      {/* Navigation */}
      <div className="flex justify-between">
        <Button variant="outline" onClick={() => store.setStep(1)}>
          上一步
        </Button>
      </div>
    </div>
  );
}
