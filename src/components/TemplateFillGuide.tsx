import { useState } from "react";
import {
  BookOpen,
  Download,
  Loader2,
  FileSpreadsheet,
  ClipboardPaste,
  ChevronRight,
  KeyRound,
  Rows3,
  FolderOpen,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { generateExampleFiles } from "@/lib/commands";

interface TemplateFillGuideProps {
  onClose: () => void;
}

export function TemplateFillGuide({ onClose }: TemplateFillGuideProps) {
  const [generating, setGenerating] = useState(false);
  const [examplePaths, setExamplePaths] = useState<{
    ledger_path: string;
    template_path: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerateExamples = async () => {
    try {
      setGenerating(true);
      setError(null);
      const result = await generateExampleFiles();
      setExamplePaths(result);
    } catch (e) {
      setError(String(e));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-background rounded-xl border shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b shrink-0">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-bold">模板填充 — 使用说明</h2>
          </div>
          <button onClick={onClose} className="rounded-full p-1.5 hover:bg-muted transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 min-h-0">
          <div className="space-y-6 pr-2">

            {/* Overview */}
            <section className="space-y-2">
              <h3 className="text-base font-semibold flex items-center gap-2">
                📋 功能概述
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                模板填充工具可以将 <strong>Excel 模板</strong> 中的占位符替换为实际数据，批量生成文件。
                支持<strong className="text-blue-600">一维字段</strong>（固定值）和
                <strong className="text-orange-600">二维字段</strong>（多行展开），一次性生成多份报告。
              </p>
            </section>

            {/* Workflow */}
            <section className="space-y-3">
              <h3 className="text-base font-semibold flex items-center gap-2">
                🔄 操作流程
              </h3>
              <div className="grid gap-3">
                <StepCard
                  number={1}
                  icon={FileSpreadsheet}
                  title="选择模板"
                  desc="导入包含占位符的 Excel 模板文件。系统会自动识别所有占位符。"
                />
                <StepCard
                  number={2}
                  icon={ClipboardPaste}
                  title="粘贴数据"
                  desc="从 Excel 中复制数据区域，直接粘贴到文本框中。系统自动解析为多条记录。"
                />
                <StepCard
                  number={3}
                  icon={FolderOpen}
                  title="预览与导出"
                  desc="预览填充效果，选择输出文件夹，批量生成填充后的 Excel 文件。"
                />
              </div>
            </section>

            {/* Placeholder syntax */}
            <section className="space-y-3">
              <h3 className="text-base font-semibold flex items-center gap-2">
                📝 占位符语法
              </h3>
              <div className="grid gap-2">
                <div className="p-3 rounded-lg border bg-blue-50/50 dark:bg-blue-950/20">
                  <div className="flex items-center gap-2 mb-1.5">
                    <KeyRound className="h-4 w-4 text-blue-600" />
                    <span className="text-sm font-semibold text-blue-700">一维字段 (上下文)</span>
                  </div>
                  <p className="text-xs text-muted-foreground mb-2">
                    每条记录填入固定值，一条记录生成一个文件。
                  </p>
                  <div className="bg-background rounded p-2 font-mono text-xs border">
                    <span className="text-blue-600">{"{"}</span>工程名称<span className="text-blue-600">{"}"}</span>
                    <span className="mx-2 text-muted-foreground">→</span>
                    替换为 "华耀城一期"
                  </div>
                </div>

                <div className="p-3 rounded-lg border bg-orange-50/50 dark:bg-orange-950/20">
                  <div className="flex items-center gap-2 mb-1.5">
                    <Rows3 className="h-4 w-4 text-orange-600" />
                    <span className="text-sm font-semibold text-orange-700">二维字段 (集合列表)</span>
                  </div>
                  <p className="text-xs text-muted-foreground mb-2">
                    占位符所在行会自动展开为多行，填入列表数据。
                  </p>
                  <div className="bg-background rounded p-2 font-mono text-xs border space-y-0.5">
                    <div>
                      <span className="text-orange-600">{"{"}</span>.检测记录.检测项目<span className="text-orange-600">{"}"}</span>
                      <span className="mx-2 text-muted-foreground">→</span>
                      展开为多行
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      格式: {"{.集合名.字段名}"}  其中 <code>集合名</code> 相同的字段会一起展开
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Data format */}
            <section className="space-y-3">
              <h3 className="text-base font-semibold flex items-center gap-2">
                📊 数据格式说明
              </h3>
              <p className="text-sm text-muted-foreground">
                从 Excel 中复制整个数据区域（含表头），直接粘贴到步骤 2 的文本框：
              </p>
              <div className="rounded-lg border overflow-hidden">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-muted/50">
                      <th className="px-3 py-1.5 text-left">
                        <Badge variant="secondary" className="text-[9px] text-blue-700 border-blue-300">一维</Badge>
                        {" "}工程名称
                      </th>
                      <th className="px-3 py-1.5 text-left">
                        <Badge variant="secondary" className="text-[9px] text-blue-700 border-blue-300">一维</Badge>
                        {" "}负责人
                      </th>
                      <th className="px-3 py-1.5 text-left">
                        <Badge variant="outline" className="text-[9px] text-orange-700 border-orange-300">二维</Badge>
                        {" "}检测项目
                      </th>
                      <th className="px-3 py-1.5 text-left">
                        <Badge variant="outline" className="text-[9px] text-orange-700 border-orange-300">二维</Badge>
                        {" "}检测结果
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t bg-blue-50/30">
                      <td className="px-3 py-1 font-medium text-blue-700">华耀城一期</td>
                      <td className="px-3 py-1 font-medium text-blue-700">张三</td>
                      <td className="px-3 py-1 text-orange-700">混凝土强度</td>
                      <td className="px-3 py-1 text-orange-700">合格</td>
                    </tr>
                    <tr className="border-t">
                      <td className="px-3 py-1 text-muted-foreground/30">(空)</td>
                      <td className="px-3 py-1 text-muted-foreground/30">(空)</td>
                      <td className="px-3 py-1 text-orange-700">钢筋拉伸</td>
                      <td className="px-3 py-1 text-orange-700">合格</td>
                    </tr>
                    <tr className="border-t bg-blue-50/30">
                      <td className="px-3 py-1 font-medium text-blue-700">翠湖花园</td>
                      <td className="px-3 py-1 font-medium text-blue-700">李四</td>
                      <td className="px-3 py-1 text-orange-700">回弹检测</td>
                      <td className="px-3 py-1 text-orange-700">合格</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="space-y-1.5 text-xs text-muted-foreground">
                <p>
                  <ChevronRight className="h-3 w-3 inline" />
                  <strong className="text-blue-600">一维列</strong>有值的行 = <strong>新记录开始</strong>（生成新文件）
                </p>
                <p>
                  <ChevronRight className="h-3 w-3 inline" />
                  <strong className="text-blue-600">一维列</strong>为空的行 = 当前记录的<strong className="text-orange-600">续行</strong>（二维数据追加）
                </p>
                <p>
                  <ChevronRight className="h-3 w-3 inline" />
                  上例产生 <strong>2 条记录 → 2 个文件</strong>。第一条有 2 行二维数据，第二条有 1 行。
                </p>
                <p>
                  <ChevronRight className="h-3 w-3 inline" />
                  如果模板<strong>没有集合占位符</strong>，则每行都是一条独立记录。
                </p>
              </div>
            </section>

            {/* Column classification */}
            <section className="space-y-3">
              <h3 className="text-base font-semibold flex items-center gap-2">
                🔍 列自动分类规则
              </h3>
              <div className="text-xs text-muted-foreground space-y-1.5 p-3 rounded-lg border bg-muted/30">
                <p>系统根据数据内容自动判断哪些列是一维、哪些是二维：</p>
                <p>• 某列<strong>存在空单元格</strong> → 判定为<strong className="text-blue-600">一维列</strong>（只在记录首行有值）</p>
                <p>• 某列<strong>所有行都有值</strong> → 判定为<strong className="text-orange-600">二维列</strong>（每行都有数据）</p>
                <p>• 如果<strong>所有列</strong>都满（无空值） → 全部视为一维（每行 = 一条记录）</p>
              </div>
            </section>

            {/* Example files */}
            <section className="space-y-3">
              <h3 className="text-base font-semibold flex items-center gap-2">
                📂 示例文件
              </h3>
              <p className="text-sm text-muted-foreground">
                点击下方按钮生成两个示例文件，可用于快速体验模板填充流程：
              </p>
              <div className="flex flex-col gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2 w-fit"
                  onClick={handleGenerateExamples}
                  disabled={generating}
                >
                  {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  {generating ? "生成中..." : "生成示例文件"}
                </Button>

                {error && (
                  <p className="text-xs text-destructive">{error}</p>
                )}

                {examplePaths && (
                  <div className="p-3 rounded-lg border bg-green-50/50 dark:bg-green-950/20 space-y-2 text-xs">
                    <p className="font-medium text-green-700 flex items-center gap-1.5">
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      示例文件已生成：
                    </p>
                    <div className="space-y-1">
                      <ExampleFileRow label="台账示例.xlsx" desc="数据源 — 从此文件复制数据粘贴" path={examplePaths.ledger_path} />
                      <ExampleFileRow label="模板示例.xlsx" desc="模板文件 — 步骤1选择此文件" path={examplePaths.template_path} />
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1.5">
                      <FolderOpen className="h-3 w-3 inline mr-0.5" />
                      文件位置: {examplePaths.template_path.replace(/[/\\][^/\\]+$/, "")}
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* Quick start */}
            <section className="space-y-3">
              <h3 className="text-base font-semibold flex items-center gap-2">
                🚀 快速上手
              </h3>
              <ol className="text-sm text-muted-foreground space-y-2 list-decimal list-inside">
                <li>点击上方<strong>「生成示例文件」</strong>按钮</li>
                <li>关闭本说明，进入<strong>步骤 1</strong>，选择生成的 <code>模板示例.xlsx</code></li>
                <li>进入<strong>步骤 2</strong>，打开生成的 <code>台账示例.xlsx</code>，全选数据区域 (含表头)，<kbd>Ctrl+C</kbd> 复制</li>
                <li>回到软件，在粘贴区域 <kbd>Ctrl+V</kbd> 粘贴</li>
                <li>确认解析结果正确（2 条记录），点击<strong>下一步</strong></li>
                <li>点击<strong>预览</strong>查看填充效果，点击<strong>导出</strong>选择文件夹，批量生成</li>
              </ol>
            </section>

          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end px-6 py-3 border-t shrink-0">
          <Button onClick={onClose}>
            知道了
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─── Sub-components ──────────────────────────────────────────────

function StepCard({
  number,
  icon: Icon,
  title,
  desc,
}: {
  number: number;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  desc: string;
}) {
  return (
    <div className="flex items-start gap-3 p-3 rounded-lg border bg-card">
      <div className="flex items-center justify-center h-7 w-7 rounded-full bg-primary text-white text-xs font-bold shrink-0">
        {number}
      </div>
      <div className="space-y-0.5">
        <p className="text-sm font-medium flex items-center gap-1.5">
          <Icon className="h-3.5 w-3.5 text-primary" />
          {title}
        </p>
        <p className="text-xs text-muted-foreground">{desc}</p>
      </div>
    </div>
  );
}

function ExampleFileRow({
  label,
  desc,
  path,
}: {
  label: string;
  desc: string;
  path: string;
}) {
  return (
    <div className="flex items-center gap-2 p-1.5 rounded bg-background border">
      <FileSpreadsheet className="h-4 w-4 text-green-600 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="font-medium text-green-800 dark:text-green-300">{label}</p>
        <p className="text-[10px] text-muted-foreground">{desc}</p>
      </div>
      <code className="text-[9px] text-muted-foreground truncate max-w-[200px]">
        {path.split(/[/\\]/).pop()}
      </code>
    </div>
  );
}
