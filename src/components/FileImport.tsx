import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { FilePlus, Trash2, ChevronRight, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAppStore } from "@/store/useAppStore";
import { parseExcelFull } from "@/lib/commands";
import type { ImportedFile } from "@/types";

export function FileImport() {
  const {
    templateConfig,
    importedFiles,
    addImportedFile,
    removeImportedFile,
    setStep,
    setLoading,
    setError,
    loading,
  } = useAppStore();

  const [expandedFile, setExpandedFile] = useState<string | null>(null);

  const handleImportFiles = async () => {
    if (!templateConfig) return;

    try {
      const selected = await open({
        multiple: true,
        filters: [{ name: "Excel", extensions: ["xlsx", "xls"] }],
      });
      if (!selected) return;

      const paths = Array.isArray(selected) ? selected : [selected];
      setLoading(true);
      setError(null);

      for (const path of paths) {
        const alreadyImported = importedFiles.some((f) => f.file_path === path);
        if (alreadyImported) continue;

        try {
          const sheets = await parseExcelFull(
            path,
            templateConfig.header_row
          );
          const fileName =
            path.split("/").pop() ?? path.split("\\").pop() ?? path;
          const importedFile: ImportedFile = {
            file_path: path,
            file_name: fileName,
            sheets,
          };
          addImportedFile(importedFile);
        } catch (e) {
          setError(`解析 ${path} 失败: ${String(e)}`);
        }
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  const totalSheets = importedFiles.reduce(
    (sum, f) => sum + f.sheets.length,
    0
  );
  const totalRows = importedFiles.reduce(
    (sum, f) => sum + f.sheets.reduce((s, sh) => s + sh.rows.length, 0),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button
            onClick={handleImportFiles}
            variant="outline"
            className="gap-2"
            disabled={loading}
          >
            <FilePlus className="h-4 w-4" />
            {loading ? "导入中..." : "添加文件"}
          </Button>
          <div className="flex gap-3 text-sm text-muted-foreground">
            <span>{importedFiles.length} 个文件</span>
            <span>{totalSheets} 个工作表</span>
            <span>{totalRows} 行数据</span>
          </div>
        </div>
      </div>

      {importedFiles.length > 0 && (
        <ScrollArea className="h-[400px] rounded-md border">
          <div className="p-4 space-y-2">
            {importedFiles.map((file) => (
              <div key={file.file_path} className="border rounded-lg">
                <div
                  className="flex items-center justify-between p-3 cursor-pointer hover:bg-accent/50 transition-colors"
                  onClick={() =>
                    setExpandedFile(
                      expandedFile === file.file_path ? null : file.file_path
                    )
                  }
                >
                  <div className="flex items-center gap-3">
                    <ChevronRight
                      className={`h-4 w-4 transition-transform ${
                        expandedFile === file.file_path ? "rotate-90" : ""
                      }`}
                    />
                    <FileSpreadsheet className="h-4 w-4 text-green-600" />
                    <span className="font-medium text-sm">
                      {file.file_name}
                    </span>
                    <Badge variant="secondary" className="text-xs">
                      {file.sheets.length} 个工作表
                    </Badge>
                    <Badge variant="outline" className="text-xs">
                      {file.sheets.reduce((s, sh) => s + sh.rows.length, 0)} 行
                    </Badge>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeImportedFile(file.file_path);
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>

                {expandedFile === file.file_path && (
                  <div className="border-t px-4 pb-3 pt-2 space-y-2">
                    {file.sheets.map((sheet) => (
                      <div
                        key={sheet.sheet_name}
                        className="rounded-md bg-muted/50 p-3"
                      >
                        <div className="flex items-center gap-2 mb-2">
                          <Badge variant="outline" className="text-xs">
                            {sheet.sheet_name}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {sheet.headers.length} 列, {sheet.rows.length} 行
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {sheet.headers.map((h, i) => (
                            <Badge
                              key={i}
                              variant="secondary"
                              className="text-xs"
                            >
                              {h}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </ScrollArea>
      )}

      {importedFiles.length === 0 && (
        <div className="flex flex-col items-center justify-center h-[300px] border-2 border-dashed rounded-lg text-muted-foreground">
          <FileSpreadsheet className="h-12 w-12 mb-4 opacity-30" />
          <p className="text-lg font-medium">暂无导入文件</p>
          <p className="text-sm">点击「添加文件」导入 Excel 文件</p>
        </div>
      )}

      <div className="flex justify-between">
        <Button variant="outline" onClick={() => setStep(0)}>
          上一步
        </Button>
        <Button
          onClick={() => setStep(2)}
          disabled={importedFiles.length === 0}
        >
          下一步: 匹配与导出
        </Button>
      </div>
    </div>
  );
}
