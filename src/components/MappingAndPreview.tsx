import { useEffect, useMemo, useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import {
  Check,
  AlertTriangle,
  X,
  Loader2,
  Download,
  ChevronDown,
  ChevronRight,
  Plus,
  ArrowRightLeft,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAppStore } from "@/store/useAppStore";
import { computeSimilarity, exportXlsx, saveConfig } from "@/lib/commands";
import type {
  HeaderGroup,
  GroupMapping,
  MappingSource,
  SimilarityResult,
  ExportRow,
} from "@/types";

// ─── helpers ───────────────────────────────────────────────────────

function buildHeaderGroups(): HeaderGroup[] {
  const { importedFiles } = useAppStore.getState();
  const map = new Map<string, HeaderGroup>();

  for (const file of importedFiles) {
    for (const sheet of file.sheets) {
      const validHeaders = sheet.headers.filter((h) => h !== "");
      const key = [...validHeaders].sort().join("\0");
      if (!map.has(key)) {
        map.set(key, { key, headers: validHeaders, sheets: [] });
      }
      map.get(key)!.sheets.push({ file, sheet });
    }
  }

  return Array.from(map.values());
}

/** Collect all data "pool" headers that are NOT currently mapped by any standard header */
function getUnmappedPoolHeaders(
  group: HeaderGroup,
  gm: GroupMapping | undefined
): string[] {
  if (!gm) return group.headers;
  const mappedValues = new Set(
    Object.values(gm.mappings)
      .filter((s) => s.type === "column" && s.value)
      .map((s) => s.value)
  );
  return group.headers.filter((h) => !mappedValues.has(h));
}

// ─── constants ────────────────────────────────────────────────────

const PREVIEW_ROW_LIMIT = 100;
const COL_MIN_W = 130;

// ─── component ─────────────────────────────────────────────────────

export function MappingAndPreview() {
  const {
    templateConfig,
    importedFiles,
    groupMappings,
    setGroupMappings,
    updateGroupMapping,
    addTemplateHeader,
    setStep,
    setError,
  } = useAppStore();

  const [isComputing, setIsComputing] = useState(false);
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(false);
  const [manualStdHeader, setManualStdHeader] = useState("");

  // Build header groups from imported files
  const headerGroups = useMemo(() => {
    if (importedFiles.length === 0) return [];
    return buildHeaderGroups();
  }, [importedFiles]);

  // Auto-compute similarity on mount when no mappings exist
  useEffect(() => {
    if (!templateConfig || headerGroups.length === 0) return;
    if (groupMappings.length > 0) return;

    let cancelled = false;

    const compute = async () => {
      setIsComputing(true);
      try {
        const results: GroupMapping[] = [];

        for (const group of headerGroups) {
          const result: SimilarityResult = await computeSimilarity(
            templateConfig.headers,
            group.headers
          );
          if (cancelled) return;

          const mappings: Record<string, MappingSource> = {};
          for (const m of result.matches) {
            if (m.match_type === "Exact" && m.matched_header) {
              mappings[m.standard_header] = {
                type: "column",
                value: m.matched_header,
                match_type: "Exact",
                candidates: m.candidates,
              };
            } else if (m.match_type === "Similar" && m.matched_header) {
              mappings[m.standard_header] = {
                type: "column",
                value: m.matched_header,
                match_type: "Similar",
                candidates: m.candidates,
              };
            } else {
              mappings[m.standard_header] = {
                type: "none",
                value: "",
                match_type: "Unmatched",
                candidates: m.candidates,
              };
            }
          }

          results.push({ groupKey: group.key, mappings });
        }

        if (!cancelled) {
          setGroupMappings(results);
          if (results.length > 0) setExpandedGroup(results[0].groupKey);
        }
      } catch (e) {
        if (!cancelled) setError(String(e));
      } finally {
        if (!cancelled) setIsComputing(false);
      }
    };

    compute();
    return () => {
      cancelled = true;
    };
  }, [templateConfig, headerGroups.length]);

  // Auto-expand first group
  useEffect(() => {
    if (expandedGroup === null && headerGroups.length > 0) {
      setExpandedGroup(headerGroups[0].key);
    }
  }, [headerGroups]);

  // ─── merge data for preview / export ────────────────────────────

  const { mergedHeaders, mergedRows } = useMemo(() => {
    if (!templateConfig || groupMappings.length === 0)
      return { mergedHeaders: [] as string[], mergedRows: [] as string[][] };

    const headers = [...templateConfig.headers, "数据来源-工作薄", "数据来源-工作表"];
    const rows: string[][] = [];

    for (const group of headerGroups) {
      const gm = groupMappings.find((g) => g.groupKey === group.key);
      if (!gm) continue;

      for (const { file, sheet } of group.sheets) {
        const headerIndexMap: Record<string, number> = {};
        sheet.headers.forEach((h, i) => {
          headerIndexMap[h] = i;
        });

        for (const dataRow of sheet.rows) {
          const row: string[] = [];

          for (const stdHeader of templateConfig.headers) {
            const src = gm.mappings[stdHeader];
            if (!src || src.type === "none") {
              row.push("");
            } else if (src.type === "column") {
              const idx = headerIndexMap[src.value];
              row.push(idx !== undefined ? (dataRow[idx] ?? "") : "");
            } else if (src.type === "manual") {
              row.push(src.value);
            } else if (src.type === "workbook") {
              row.push(file.file_name);
            } else if (src.type === "sheet") {
              row.push(sheet.sheet_name);
            }
          }

          row.push(file.file_name, sheet.sheet_name);
          rows.push(row);
        }
      }
    }

    return { mergedHeaders: headers, mergedRows: rows };
  }, [templateConfig, groupMappings, headerGroups]);

  // ─── export ─────────────────────────────────────────────────────

  const handleExport = async () => {
    try {
      setExporting(true);
      const filePath = await save({
        filters: [{ name: "Excel", extensions: ["xlsx"] }],
        defaultPath: "汇总结果.xlsx",
      });
      if (!filePath) {
        setExporting(false);
        return;
      }

      const exportRows: ExportRow[] = mergedRows.map((values) => ({
        values,
      }));

      await exportXlsx({
        headers: mergedHeaders,
        rows: exportRows,
        output_path: filePath,
      });

      setExported(true);
    } catch (e) {
      setError(String(e));
    } finally {
      setExporting(false);
    }
  };

  // ─── enrich helper ──────────────────────────────────────────────

  const handleEnrichHeader = (col: string) => {
    addTemplateHeader(col);
    if (templateConfig) {
      const updated = {
        ...templateConfig,
        headers: [...templateConfig.headers, col],
      };
      saveConfig(updated).catch(() => {});
    }
    setGroupMappings([]);
  };

  // ─── guards ─────────────────────────────────────────────────────

  if (!templateConfig || importedFiles.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[400px] gap-4">
        <p className="text-muted-foreground">请先完成模板设置和文件导入</p>
      </div>
    );
  }

  if (isComputing) {
    return (
      <div className="flex flex-col items-center justify-center h-[400px] gap-4">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-muted-foreground">正在计算表头相似度...</p>
      </div>
    );
  }

  const stdHeaders = templateConfig.headers;

  // ─── render ─────────────────────────────────────────────────────

  return (
    <div className="space-y-4">
      {/* Top bar: summary + export */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-semibold">
            标准表头 {stdHeaders.length} 列
          </h3>
          <span className="text-xs text-muted-foreground">
            · {headerGroups.length} 组数据结构
            · {mergedRows.length} 行数据
          </span>
        </div>
        <div className="flex items-center gap-2">
          {exported && <Badge variant="success" className="text-xs">导出成功</Badge>}
          <Button
            onClick={handleExport}
            disabled={exporting || mergedRows.length === 0}
            className="gap-1.5"
            size="sm"
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            {exporting ? "导出中..." : "导出 Excel"}
          </Button>
        </div>
      </div>

      {/* Per-group unified table */}
      {headerGroups.map((group) => {
        const gm = groupMappings.find((g) => g.groupKey === group.key);
        const isExpanded = expandedGroup === group.key;
        const unmappedPool = getUnmappedPoolHeaders(group, gm);

        // Build preview rows for this group
        const previewRows: { cells: string[]; source: string }[] = [];
        if (gm) {
          for (const { file, sheet } of group.sheets) {
            const headerIndexMap: Record<string, number> = {};
            sheet.headers.forEach((h, i) => {
              headerIndexMap[h] = i;
            });
            for (const dataRow of sheet.rows) {
              if (previewRows.length >= PREVIEW_ROW_LIMIT) break;
              const cells: string[] = [];
              for (const stdH of stdHeaders) {
                const src = gm.mappings[stdH];
                if (!src || src.type === "none") {
                  cells.push("");
                } else if (src.type === "column") {
                  const idx = headerIndexMap[src.value];
                  cells.push(idx !== undefined ? (dataRow[idx] ?? "") : "");
                } else if (src.type === "manual") {
                  cells.push(src.value);
                } else if (src.type === "workbook") {
                  cells.push(file.file_name);
                } else if (src.type === "sheet") {
                  cells.push(sheet.sheet_name);
                }
              }
              previewRows.push({
                cells,
                source: `${file.file_name} / ${sheet.sheet_name}`,
              });
            }
            if (previewRows.length >= PREVIEW_ROW_LIMIT) break;
          }
        }

        return (
          <div key={group.key} className="border rounded-lg overflow-hidden">
            {/* Group toggle bar */}
            <button
              className="w-full flex items-center gap-3 px-4 py-2.5 bg-muted/40 hover:bg-muted/60 transition-colors text-left"
              onClick={() =>
                setExpandedGroup(isExpanded ? null : group.key)
              }
            >
              {isExpanded ? (
                <ChevronDown className="h-4 w-4 shrink-0" />
              ) : (
                <ChevronRight className="h-4 w-4 shrink-0" />
              )}
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <span className="text-sm font-medium">
                  {group.sheets.length} 个工作表
                </span>
                <span className="text-xs text-muted-foreground">·</span>
                <span className="text-xs text-muted-foreground">
                  数据池 {group.headers.length} 列
                </span>
                <span className="text-xs text-muted-foreground truncate ml-1">
                  {group.sheets
                    .map((s) => `${s.file.file_name}/${s.sheet.sheet_name}`)
                    .join("、")}
                </span>
              </div>
            </button>

            {/* Expanded: unified table */}
            {isExpanded && gm && (
              <div className="border-t">
                {/* Scrollable container: both H and V */}
                <div
                  className="overflow-auto"
                  style={{ maxHeight: "calc(100vh - 280px)" }}
                >
                  <table
                    className="text-sm border-collapse"
                    style={{ minWidth: stdHeaders.length * COL_MIN_W + 60 }}
                  >
                    {/* Row 1: Standard headers */}
                    <thead className="sticky top-0 z-20">
                      <tr className="bg-primary/5">
                        <th className="sticky left-0 z-30 bg-primary/10 px-2 py-2 text-xs text-muted-foreground font-mono w-[52px] min-w-[52px] text-center border-r border-b">
                          #
                        </th>
                        {stdHeaders.map((h, i) => {
                          const src = gm.mappings[h];
                          const matchType = src?.match_type ?? "Unmatched";
                          return (
                            <th
                              key={i}
                              className="px-2 py-2 text-left font-semibold whitespace-nowrap border-r border-b"
                              style={{ minWidth: COL_MIN_W }}
                            >
                              <div className="flex items-center gap-1">
                                {matchType === "Exact" ? (
                                  <Check className="h-3 w-3 text-green-600 shrink-0" />
                                ) : matchType === "Similar" ? (
                                  <AlertTriangle className="h-3 w-3 text-yellow-600 shrink-0" />
                                ) : (
                                  <X className="h-3 w-3 text-red-400 shrink-0" />
                                )}
                                <span className="truncate text-xs">{h}</span>
                              </div>
                            </th>
                          );
                        })}
                        <th className="px-2 py-2 text-left text-xs font-semibold whitespace-nowrap border-b" style={{ minWidth: 180 }}>
                          数据来源
                        </th>
                      </tr>

                      {/* Row 2: Mapping selectors */}
                      <tr className="bg-muted/60">
                        <td className="sticky left-0 z-30 bg-muted/80 px-2 py-1.5 text-[10px] text-muted-foreground text-center border-r border-b font-medium">
                          <ArrowRightLeft className="h-3.5 w-3.5 mx-auto" />
                        </td>
                        {stdHeaders.map((stdH) => {
                          const src = gm.mappings[stdH] ?? {
                            type: "none" as const,
                            value: "",
                            match_type: "Unmatched" as const,
                            candidates: [],
                          };
                          return (
                            <td
                              key={stdH}
                              className="px-1.5 py-1.5 border-r border-b"
                              style={{ minWidth: COL_MIN_W }}
                            >
                              <MappingSelector
                                src={src}
                                groupHeaders={group.headers}
                                onChange={(newSrc) =>
                                  updateGroupMapping(group.key, stdH, newSrc)
                                }
                              />
                            </td>
                          );
                        })}
                        <td className="px-2 py-1.5 text-[10px] text-muted-foreground border-b italic">
                          自动
                        </td>
                      </tr>
                    </thead>

                    {/* Row 3+: Preview data */}
                    <tbody>
                      {previewRows.length === 0 && (
                        <tr>
                          <td
                            colSpan={stdHeaders.length + 2}
                            className="text-center py-8 text-muted-foreground text-sm"
                          >
                            暂无预览数据
                          </td>
                        </tr>
                      )}
                      {previewRows.map((pr, rowIdx) => (
                        <tr
                          key={rowIdx}
                          className="border-b hover:bg-accent/20 transition-colors"
                        >
                          <td className="sticky left-0 z-10 bg-background px-2 py-1.5 text-[10px] text-muted-foreground font-mono text-center border-r">
                            {rowIdx + 1}
                          </td>
                          {pr.cells.map((cell, colIdx) => (
                            <td
                              key={colIdx}
                              className="px-2 py-1.5 whitespace-nowrap max-w-[200px] truncate text-xs border-r"
                              title={cell}
                            >
                              {cell || (
                                <span className="text-muted-foreground/30">
                                  —
                                </span>
                              )}
                            </td>
                          ))}
                          <td className="px-2 py-1.5 text-[10px] text-muted-foreground whitespace-nowrap">
                            {pr.source}
                          </td>
                        </tr>
                      ))}
                      {previewRows.length >= PREVIEW_ROW_LIMIT && (
                        <tr>
                          <td
                            colSpan={stdHeaders.length + 2}
                            className="text-center py-2 text-xs text-muted-foreground"
                          >
                            仅预览前 {PREVIEW_ROW_LIMIT} 行
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Remaining pool: unmapped data fields */}
                {unmappedPool.length > 0 && (
                  <div className="px-4 py-3 bg-amber-50/60 dark:bg-amber-950/20 border-t space-y-2">
                    <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                      数据池中未使用的字段 ({unmappedPool.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {unmappedPool.map((col) => (
                        <Badge
                          key={col}
                          variant="outline"
                          className="text-xs gap-1 pr-1 border-amber-300 text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/30 transition-colors"
                        >
                          {col}
                          <button
                            className="ml-1 rounded-full p-0.5 hover:bg-green-200 dark:hover:bg-green-800 transition-colors"
                            title="添加到标准表头"
                            onClick={() => handleEnrichHeader(col)}
                          >
                            <Plus className="h-3 w-3 text-green-600" />
                          </button>
                          <button
                            className="rounded-full p-0.5 hover:bg-red-200 dark:hover:bg-red-800 transition-colors"
                            title="丢弃（不使用）"
                          >
                            <Trash2 className="h-3 w-3 text-muted-foreground" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* Manual add standard header */}
      <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/30 border border-dashed">
        <span className="text-xs text-muted-foreground shrink-0">手动添加标准字段:</span>
        <Input
          className="h-7 w-[180px] text-xs"
          placeholder="字段名"
          value={manualStdHeader}
          onChange={(e) => setManualStdHeader(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && manualStdHeader.trim()) {
              handleEnrichHeader(manualStdHeader.trim());
              setManualStdHeader("");
            }
          }}
        />
        <Button
          variant="outline"
          size="sm"
          className="gap-1 h-7 text-xs"
          disabled={!manualStdHeader.trim()}
          onClick={() => {
            handleEnrichHeader(manualStdHeader.trim());
            setManualStdHeader("");
          }}
        >
          <Plus className="h-3 w-3" />
          添加
        </Button>
      </div>

      {/* Navigation */}
      <div className="flex justify-between">
        <Button variant="outline" onClick={() => setStep(1)}>
          上一步
        </Button>
      </div>
    </div>
  );
}

// ─── MappingSelector: compact dropdown for each column ────────────

function MappingSelector({
  src,
  groupHeaders,
  onChange,
}: {
  src: MappingSource;
  groupHeaders: string[];
  onChange: (src: MappingSource) => void;
}) {
  const [manualValue, setManualValue] = useState(
    src.type === "manual" ? src.value : ""
  );

  // Build a combined value for the single dropdown
  // Format: "col:header_name" | "manual" | "workbook" | "sheet" | "none"
  const currentVal = useMemo(() => {
    if (src.type === "column" && src.value) return `col:${src.value}`;
    if (src.type === "manual") return "__manual__";
    if (src.type === "workbook") return "__workbook__";
    if (src.type === "sheet") return "__sheet__";
    return "__none__";
  }, [src.type, src.value]);

  const handleChange = (val: string) => {
    if (val.startsWith("col:")) {
      const header = val.slice(4);
      const candidate = src.candidates.find((c) => c.header === header);
      onChange({
        ...src,
        type: "column",
        value: header,
        match_type: candidate && candidate.similarity === 1 ? "Exact" : "Similar",
      });
    } else if (val === "__manual__") {
      onChange({ ...src, type: "manual", value: manualValue, match_type: "Exact" });
    } else if (val === "__workbook__") {
      onChange({ ...src, type: "workbook", value: "", match_type: "Exact" });
    } else if (val === "__sheet__") {
      onChange({ ...src, type: "sheet", value: "", match_type: "Exact" });
    } else {
      onChange({ ...src, type: "none", value: "", match_type: "Unmatched" });
    }
  };

  const handleManualBlur = () => {
    if (src.type === "manual") {
      onChange({ ...src, value: manualValue, match_type: manualValue ? "Exact" : "Unmatched" });
    }
  };

  // Sort candidates by similarity desc, then add remaining group headers
  const sortedCandidates = [...src.candidates].filter((c) => c.header !== "");
  const candidateHeaders = new Set(sortedCandidates.map((c) => c.header));
  const extraHeaders = groupHeaders.filter((h) => h && !candidateHeaders.has(h));

  return (
    <div className="space-y-1">
      <Select value={currentVal} onValueChange={handleChange}>
        <SelectTrigger className="h-7 w-full text-[11px] px-2">
          <SelectValue placeholder="选择数据列…" />
        </SelectTrigger>
        <SelectContent>
          {/* Column candidates (sorted by similarity) */}
          {sortedCandidates.length > 0 && (
            <>
              {sortedCandidates.map((c) => (
                <SelectItem key={c.header} value={`col:${c.header}`}>
                  <span className="flex items-center gap-1">
                    {c.similarity === 1 ? (
                      <Check className="h-3 w-3 text-green-600" />
                    ) : (
                      <AlertTriangle className="h-3 w-3 text-yellow-500" />
                    )}
                    {c.header}
                    <span className="text-muted-foreground ml-1">
                      {(c.similarity * 100).toFixed(0)}%
                    </span>
                  </span>
                </SelectItem>
              ))}
            </>
          )}
          {/* Extra headers not in candidates */}
          {extraHeaders.map((h) => (
            <SelectItem key={h} value={`col:${h}`}>
              {h}
            </SelectItem>
          ))}
          {/* Separator + special types */}
          <SelectItem value="__manual__">
            <span className="text-muted-foreground">✏ 手动输入</span>
          </SelectItem>
          <SelectItem value="__workbook__">
            <span className="text-muted-foreground">📁 工作薄名称</span>
          </SelectItem>
          <SelectItem value="__sheet__">
            <span className="text-muted-foreground">📄 工作表名称</span>
          </SelectItem>
          <SelectItem value="__none__">
            <span className="text-muted-foreground">— 不填</span>
          </SelectItem>
        </SelectContent>
      </Select>
      {/* Inline manual input */}
      {src.type === "manual" && (
        <Input
          className="h-6 text-[10px] px-1.5"
          placeholder="固定值"
          value={manualValue}
          onChange={(e) => setManualValue(e.target.value)}
          onBlur={handleManualBlur}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleManualBlur();
          }}
        />
      )}
    </div>
  );
}
