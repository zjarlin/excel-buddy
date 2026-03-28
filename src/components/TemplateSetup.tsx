import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { FileSpreadsheet, Check, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAppStore } from "@/store/useAppStore";
import { parseExcelPreview, saveConfig, listConfigs, deleteConfig } from "@/lib/commands";
import type { TemplateConfig } from "@/types";

export function TemplateSetup() {
  const {
    templateConfig,
    setTemplateConfig,
    setTemplatePreviewRows,
    setStep,
    setLoading,
    setError,
  } = useAppStore();

  const [savedTemplates, setSavedTemplates] = useState<TemplateConfig[]>([]);
  const [mode, setMode] = useState<"list" | "new">(
    templateConfig ? "list" : "list"
  );
  const [filePath, setFilePath] = useState<string>("");
  const [fileName, setFileName] = useState<string>("");
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>("");
  const [selectedRow, setSelectedRow] = useState<number | null>(null);
  const [previewRows, setPreviewRows] = useState<string[][]>([]);
  const [editableHeaders, setEditableHeaders] = useState<string[]>([]);
  const [manualHeader, setManualHeader] = useState("");

  useEffect(() => {
    loadSavedTemplates();
  }, []);

  const loadSavedTemplates = async () => {
    try {
      const configs = await listConfigs();
      setSavedTemplates(configs);
      if (configs.length === 0) {
        setMode("new");
      }
    } catch {
      setSavedTemplates([]);
      setMode("new");
    }
  };

  const handleSelectSaved = (config: TemplateConfig) => {
    setTemplateConfig(config);
    setTemplatePreviewRows([]);
    setStep(1);
  };

  const handleDeleteSaved = async (name: string) => {
    try {
      await deleteConfig(name);
      await loadSavedTemplates();
      if (templateConfig?.name === name) {
        setTemplateConfig(null as unknown as TemplateConfig);
      }
    } catch (e) {
      setError(String(e));
    }
  };

  const handleSelectFile = async () => {
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "Excel", extensions: ["xlsx", "xls"] }],
      });
      if (!selected) return;

      const path = typeof selected === "string" ? selected : selected;
      setFilePath(path);
      const rawName = path.split("/").pop() ?? path.split("\\").pop() ?? path;
      setFileName(rawName);
      setLoading(true);
      setError(null);

      const preview = await parseExcelPreview(path, undefined, 30);
      setPreviewRows(preview.rows);
      setSheetNames(preview.sheet_names);
      setSelectedSheet(preview.current_sheet);
      setSelectedRow(null);
      setTemplatePreviewRows(preview.rows);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleSheetChange = async (sheet: string) => {
    try {
      setSelectedSheet(sheet);
      setLoading(true);
      const preview = await parseExcelPreview(filePath, sheet, 30);
      setPreviewRows(preview.rows);
      setSelectedRow(null);
      setTemplatePreviewRows(preview.rows);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  // When user selects a header row, populate editableHeaders
  useEffect(() => {
    if (selectedRow !== null && previewRows[selectedRow]) {
      const detected = previewRows[selectedRow].filter((h) => h.trim() !== "");
      setEditableHeaders(detected);
    }
  }, [selectedRow, previewRows]);

  const handleAddHeader = () => {
    const h = manualHeader.trim();
    if (!h || editableHeaders.includes(h)) return;
    setEditableHeaders((prev) => [...prev, h]);
    setManualHeader("");
  };

  const handleRemoveHeader = (header: string) => {
    setEditableHeaders((prev) => prev.filter((h) => h !== header));
  };

  const handleConfirm = async () => {
    if (selectedRow === null || !filePath) return;
    const headers = editableHeaders.filter((h) => h.trim() !== "");
    if (headers.length === 0) {
      setError("没有有效的表头字段");
      return;
    }

    const config: TemplateConfig = {
      name: fileName,
      file_path: filePath,
      header_row: selectedRow,
      headers,
    };

    try {
      setTemplateConfig(config);
      await saveConfig(config);
      await loadSavedTemplates();
      setStep(1);
    } catch (e) {
      setError(String(e));
    }
  };

  return (
    <div className="space-y-6">
      {/* Saved templates section */}
      {savedTemplates.length > 0 && mode === "list" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold">已保存的模板</h3>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setMode("new")}
            >
              <Plus className="h-3.5 w-3.5" />
              上传新模板
            </Button>
          </div>
          <div className="grid gap-2">
            {savedTemplates.map((tpl) => (
              <div
                key={tpl.name}
                className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer transition-colors hover:bg-accent/50 ${
                  templateConfig?.name === tpl.name
                    ? "ring-2 ring-primary bg-primary/5"
                    : ""
                }`}
                onClick={() => handleSelectSaved(tpl)}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FileSpreadsheet className="h-5 w-5 text-green-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium text-sm truncate">{tpl.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {tpl.headers.length} 个表头字段 · 第 {tpl.header_row + 1} 行
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex flex-wrap gap-1 max-w-[300px]">
                    {tpl.headers.slice(0, 5).map((h, i) => (
                      <Badge key={i} variant="secondary" className="text-xs">
                        {h}
                      </Badge>
                    ))}
                    {tpl.headers.length > 5 && (
                      <Badge variant="outline" className="text-xs">
                        +{tpl.headers.length - 5}
                      </Badge>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 ml-2"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteSaved(tpl.name);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* New template upload section */}
      {mode === "new" && (
        <>
          {savedTemplates.length > 0 && (
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">上传新模板</h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setMode("list")}
              >
                返回已保存模板
              </Button>
            </div>
          )}

          <div className="flex items-center gap-4">
            <Button onClick={handleSelectFile} variant="outline" className="gap-2">
              <FileSpreadsheet className="h-4 w-4" />
              选择模板文件
            </Button>
            {fileName && (
              <span className="text-sm text-muted-foreground">{fileName}</span>
            )}
          </div>

          {sheetNames.length > 1 && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium">工作表:</span>
              {sheetNames.map((name) => (
                <Badge
                  key={name}
                  variant={name === selectedSheet ? "default" : "outline"}
                  className="cursor-pointer"
                  onClick={() => handleSheetChange(name)}
                >
                  {name}
                </Badge>
              ))}
            </div>
          )}

          {previewRows.length > 0 && (
            <div className="space-y-3">
              <p className="text-sm font-medium">
                请点击表头所在行（当前选中: {selectedRow !== null ? `第 ${selectedRow + 1} 行` : "未选择"}）
              </p>
              <ScrollArea className="h-[350px] rounded-md border">
                <div className="min-w-max">
                  <table className="w-full text-sm">
                    <tbody>
                      {previewRows.map((row, rowIdx) => (
                        <tr
                          key={rowIdx}
                          className={`cursor-pointer border-b transition-colors hover:bg-accent/50 ${
                            selectedRow === rowIdx
                              ? "bg-primary/10 ring-2 ring-primary ring-inset"
                              : ""
                          }`}
                          onClick={() => setSelectedRow(rowIdx)}
                        >
                          <td className="px-3 py-2 text-muted-foreground font-mono text-xs w-12 text-right border-r">
                            {rowIdx + 1}
                          </td>
                          {row.map((cell, colIdx) => (
                            <td
                              key={colIdx}
                              className={`px-3 py-2 whitespace-nowrap max-w-[200px] truncate ${
                                selectedRow === rowIdx ? "font-semibold" : ""
                              }`}
                            >
                              {cell || <span className="text-muted-foreground/30">—</span>}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </ScrollArea>
            </div>
          )}

          {selectedRow !== null && editableHeaders.length > 0 && (
            <div className="space-y-3">
              <p className="text-sm font-medium">
                表头字段 ({editableHeaders.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {editableHeaders.map((header, idx) => (
                  <Badge key={idx} variant="secondary" className="gap-1 pr-1">
                    {header}
                    <button
                      className="ml-0.5 rounded-full hover:bg-foreground/10 p-0.5"
                      onClick={() => handleRemoveHeader(header)}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <Input
                  className="h-8 w-[200px] text-xs"
                  placeholder="手动添加表头字段"
                  value={manualHeader}
                  onChange={(e) => setManualHeader(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleAddHeader();
                  }}
                />
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1 h-8"
                  disabled={!manualHeader.trim()}
                  onClick={handleAddHeader}
                >
                  <Plus className="h-3.5 w-3.5" />
                  添加
                </Button>
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <Button
              onClick={handleConfirm}
              disabled={selectedRow === null || !filePath}
              className="gap-2"
            >
              <Check className="h-4 w-4" />
              确认并保存模板
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
