import { create } from "zustand";
import type {
  TemplateConfig,
  ImportedFile,
  GroupMapping,
  MappingSource,
} from "@/types";

interface AppState {
  currentStep: number;
  setStep: (step: number) => void;

  // Template
  templateConfig: TemplateConfig | null;
  templatePreviewRows: string[][];
  setTemplateConfig: (config: TemplateConfig) => void;
  setTemplatePreviewRows: (rows: string[][]) => void;

  // Template header editing
  addTemplateHeader: (header: string) => void;
  removeTemplateHeader: (header: string) => void;

  // Imported files
  importedFiles: ImportedFile[];
  addImportedFile: (file: ImportedFile) => void;
  removeImportedFile: (filePath: string) => void;
  clearImportedFiles: () => void;

  // Grouped column mappings
  groupMappings: GroupMapping[];
  setGroupMappings: (gm: GroupMapping[]) => void;
  updateGroupMapping: (
    groupKey: string,
    standardHeader: string,
    source: MappingSource
  ) => void;

  // Loading
  loading: boolean;
  setLoading: (loading: boolean) => void;
  error: string | null;
  setError: (error: string | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  currentStep: 0,
  setStep: (step) => set({ currentStep: step }),

  templateConfig: null,
  templatePreviewRows: [],
  setTemplateConfig: (config) => set({ templateConfig: config }),
  setTemplatePreviewRows: (rows) => set({ templatePreviewRows: rows }),

  addTemplateHeader: (header) =>
    set((state) => {
      if (!state.templateConfig) return {};
      if (state.templateConfig.headers.includes(header)) return {};
      return {
        templateConfig: {
          ...state.templateConfig,
          headers: [...state.templateConfig.headers, header],
        },
      };
    }),
  removeTemplateHeader: (header) =>
    set((state) => {
      if (!state.templateConfig) return {};
      return {
        templateConfig: {
          ...state.templateConfig,
          headers: state.templateConfig.headers.filter((h) => h !== header),
        },
      };
    }),

  importedFiles: [],
  addImportedFile: (file) =>
    set((state) => ({ importedFiles: [...state.importedFiles, file] })),
  removeImportedFile: (filePath) =>
    set((state) => ({
      importedFiles: state.importedFiles.filter((f) => f.file_path !== filePath),
    })),
  clearImportedFiles: () => set({ importedFiles: [], groupMappings: [] }),

  groupMappings: [],
  setGroupMappings: (gm) => set({ groupMappings: gm }),
  updateGroupMapping: (groupKey, standardHeader, source) =>
    set((state) => ({
      groupMappings: state.groupMappings.map((gm) =>
        gm.groupKey === groupKey
          ? { ...gm, mappings: { ...gm.mappings, [standardHeader]: source } }
          : gm
      ),
    })),

  loading: false,
  setLoading: (loading) => set({ loading }),
  error: null,
  setError: (error) => set({ error }),
}));
