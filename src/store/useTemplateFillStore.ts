import { create } from "zustand";
import type { PlaceholderInfo, MergedRegion, FillResult } from "@/types";

/**
 * One parsed record from the unified data table.
 * Each record → one output file.
 *   context: 1d key-value pairs  (e.g. {projectName:"华耀城1", name:"张三1"})
 *   listRows: all rows (including the first) for 2d collection columns
 *             (e.g. [{二维字段1:"值1", 二维字段2:"值2"}, {二维字段1:"值2", ...}])
 */
export interface ParsedRecord {
  context: Record<string, string>;
  listRows: Record<string, string>[];
}

interface TemplateFillState {
  currentStep: number;
  setStep: (step: number) => void;

  // Template file
  templatePath: string;
  templateFileName: string;
  sheetNames: string[];
  selectedSheet: string;
  previewRows: string[][];
  mergedRegions: MergedRegion[];
  placeholders: PlaceholderInfo[];
  uniqueFields: string[];
  setTemplate: (data: {
    path: string;
    fileName: string;
    sheetNames: string[];
    selectedSheet: string;
    previewRows: string[][];
    mergedRegions: MergedRegion[];
    placeholders: PlaceholderInfo[];
    uniqueFields: string[];
  }) => void;
  setSelectedSheet: (sheet: string) => void;
  updateScan: (data: {
    previewRows: string[][];
    mergedRegions: MergedRegion[];
    placeholders: PlaceholderInfo[];
    uniqueFields: string[];
    currentSheet: string;
  }) => void;
  addPlaceholder: (p: PlaceholderInfo) => void;
  removePlaceholder: (raw: string) => void;

  // Unified data: parsed from a single table paste
  headers: string[];
  /** Column indices that are 1d context (non-empty only on record-start rows) */
  contextColIndices: number[];
  /** Column indices that are 2d list (may have values on continuation rows) */
  listColIndices: number[];
  parsedRecords: ParsedRecord[];
  setParsedData: (data: {
    headers: string[];
    contextColIndices: number[];
    listColIndices: number[];
    parsedRecords: ParsedRecord[];
  }) => void;

  // Fill result
  fillResult: FillResult | null;
  setFillResult: (result: FillResult | null) => void;

  // Loading & error
  loading: boolean;
  setLoading: (loading: boolean) => void;
  error: string | null;
  setError: (error: string | null) => void;

  // Reset
  reset: () => void;
}

const initialState = {
  currentStep: 0,
  templatePath: "",
  templateFileName: "",
  sheetNames: [],
  selectedSheet: "",
  previewRows: [] as string[][],
  mergedRegions: [] as MergedRegion[],
  placeholders: [] as PlaceholderInfo[],
  uniqueFields: [] as string[],
  headers: [] as string[],
  contextColIndices: [] as number[],
  listColIndices: [] as number[],
  parsedRecords: [] as ParsedRecord[],
  fillResult: null as FillResult | null,
  loading: false,
  error: null as string | null,
};

export const useTemplateFillStore = create<TemplateFillState>((set) => ({
  ...initialState,

  setStep: (step) => set({ currentStep: step }),

  setTemplate: (data) =>
    set({
      templatePath: data.path,
      templateFileName: data.fileName,
      sheetNames: data.sheetNames,
      selectedSheet: data.selectedSheet,
      previewRows: data.previewRows,
      mergedRegions: data.mergedRegions,
      placeholders: data.placeholders,
      uniqueFields: data.uniqueFields,
    }),

  setSelectedSheet: (sheet) => set({ selectedSheet: sheet }),

  updateScan: (data) =>
    set({
      previewRows: data.previewRows,
      mergedRegions: data.mergedRegions,
      placeholders: data.placeholders,
      uniqueFields: data.uniqueFields,
      selectedSheet: data.currentSheet,
    }),

  addPlaceholder: (p) =>
    set((state) => ({ placeholders: [...state.placeholders, p] })),

  removePlaceholder: (raw) =>
    set((state) => ({
      placeholders: state.placeholders.filter((p) => p.raw !== raw),
    })),

  setParsedData: (data) =>
    set({
      headers: data.headers,
      contextColIndices: data.contextColIndices,
      listColIndices: data.listColIndices,
      parsedRecords: data.parsedRecords,
    }),

  setFillResult: (result) => set({ fillResult: result }),

  setLoading: (loading) => set({ loading }),
  setError: (error) => set({ error }),

  reset: () => set(initialState),
}));
