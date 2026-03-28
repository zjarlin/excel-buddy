import { useState } from "react";
import {
  FileSpreadsheet,
  Upload,
  GitCompare,
  Check,
  AlertCircle,
  X,
  FolderOpen,
  FileText,
  Layers,
} from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { openDataDir } from "@/lib/commands";
import { Button } from "@/components/ui/button";
import { TemplateSetup } from "@/components/TemplateSetup";
import { FileImport } from "@/components/FileImport";
import { MappingAndPreview } from "@/components/MappingAndPreview";
import { TemplateFill } from "@/components/TemplateFill";
import { cn } from "@/lib/utils";
import { ErrorBoundary } from "@/components/ErrorBoundary";

const steps = [
  { label: "模板设置", icon: FileSpreadsheet, description: "导入并选择表头" },
  { label: "导入文件", icon: Upload, description: "批量导入 Excel" },
  { label: "匹配与导出", icon: GitCompare, description: "表头匹配 · 预览 · 导出" },
];

type FeatureTab = "summary" | "fill";

function App() {
  const [featureTab, setFeatureTab] = useState<FeatureTab>("summary");
  const { currentStep, setStep, error, setError, loading } =
    useAppStore();

  const renderStep = () => {
    switch (currentStep) {
      case 0:
        return <TemplateSetup />;
      case 1:
        return <FileImport />;
      case 2:
        return <MappingAndPreview />;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card">
        <div className="max-w-6xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="h-6 w-6 text-primary" />
              <h1 className="text-xl font-bold">Excel Buddy</h1>
              {/* Feature tab switcher */}
              <div className="flex gap-0.5 p-0.5 bg-muted rounded-md ml-2">
                <button
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1 text-sm rounded transition-colors",
                    featureTab === "summary"
                      ? "bg-background shadow-sm font-medium text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  onClick={() => setFeatureTab("summary")}
                >
                  <Layers className="h-3.5 w-3.5" />
                  汇总工具
                </button>
                <button
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1 text-sm rounded transition-colors",
                    featureTab === "fill"
                      ? "bg-background shadow-sm font-medium text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                  onClick={() => setFeatureTab("fill")}
                >
                  <FileText className="h-3.5 w-3.5" />
                  模板填充
                </button>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 text-muted-foreground"
              onClick={() => openDataDir().catch((e) => setError(String(e)))}
            >
              <FolderOpen className="h-4 w-4" />
              数据目录
            </Button>
          </div>
        </div>
      </header>

      {/* Stepper - only show for summary mode */}
      {featureTab === "summary" && (
        <nav className="border-b bg-card/50">
          <div className="max-w-6xl mx-auto px-6 py-3">
            <div className="flex items-center">
              {steps.map((step, idx) => {
                const Icon = step.icon;
                const isActive = idx === currentStep;
                const isCompleted = idx < currentStep;
                const isClickable = idx <= currentStep;

                return (
                  <div key={idx} className="flex items-center flex-1">
                    <button
                      onClick={() => isClickable && setStep(idx)}
                      disabled={!isClickable}
                      className={cn(
                        "flex items-center gap-2 px-3 py-2 rounded-lg transition-colors text-left",
                        isActive && "bg-primary/10 text-primary",
                        isCompleted &&
                          "text-green-700 hover:bg-green-50 cursor-pointer",
                        !isActive &&
                          !isCompleted &&
                          "text-muted-foreground cursor-not-allowed"
                      )}
                    >
                      <div
                        className={cn(
                          "flex items-center justify-center h-8 w-8 rounded-full border-2 transition-colors",
                          isActive && "border-primary bg-primary text-white",
                          isCompleted &&
                            "border-green-600 bg-green-600 text-white",
                          !isActive &&
                            !isCompleted &&
                            "border-muted-foreground/30"
                        )}
                      >
                        {isCompleted ? (
                          <Check className="h-4 w-4" />
                        ) : (
                          <Icon className="h-4 w-4" />
                        )}
                      </div>
                      <div className="hidden sm:block">
                        <p className="text-sm font-medium">{step.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {step.description}
                        </p>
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
          </div>
        </nav>
      )}

      {/* Error bar */}
      {error && (
        <div className="max-w-6xl mx-auto px-6 pt-4">
          <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 text-destructive border border-destructive/20">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <p className="text-sm flex-1">{error}</p>
            <button onClick={() => setError(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Loading overlay */}
      {loading && (
        <div className="max-w-6xl mx-auto px-6 pt-4">
          <div className="h-1 bg-primary/20 rounded-full overflow-hidden">
            <div className="h-full bg-primary rounded-full animate-pulse w-2/3" />
          </div>
        </div>
      )}

      {/* Main content */}
      <main className="max-w-6xl mx-auto px-6 py-6">
        <div className="bg-card rounded-xl border p-6 shadow-sm">
          {featureTab === "summary" ? (
            <ErrorBoundary key={currentStep}>
              {renderStep()}
            </ErrorBoundary>
          ) : (
            <ErrorBoundary key="fill">
              <TemplateFill />
            </ErrorBoundary>
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
