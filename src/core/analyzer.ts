import path from "node:path";
import fs from "node:fs/promises";
import { AnalysisResult, FileType } from "../types/manifest.js";
import { getAnalysisPrompt, parseAnalysisResponse } from "../prompts/analyze.js";
import { detectFileType, detectLanguage } from "../utils/languageDetect.js";
import { progress } from "../utils/progress.js";

/**
 * Interface for LLM client that can be injected
 */
export interface LLMClient {
  complete(prompt: string): Promise<string>;
}

/**
 * Simple console-based mock LLM for testing
 */
export class MockLLMClient implements LLMClient {
  async complete(prompt: string): Promise<string> {
    // Extract file path from prompt for mock response
    const fileMatch = prompt.match(/File:\s*(.+)/);
    const filePath = fileMatch?.[1] || "unknown";
    
    return `Summary: This file contains code implementation.
Imports: none
Exports: none
Type: code`;
  }
}

/**
 * AI-powered file analyzer that extracts summary, imports, exports, and file type
 */
export class FileAnalyzer {
  constructor(private llmClient: LLMClient) {}
  
  /**
   * Analyze a single file using the LLM
   */
  async analyze(filePath: string, content: string): Promise<AnalysisResult> {
    // Get fallback type from extension-based detection
    const fallbackType = detectFileType(filePath);
    
    // For very small files, use simple heuristics
    if (content.trim().length < 10) {
      return {
        summary: "Empty or minimal file",
        imports: [],
        exports: [],
        type: fallbackType,
      };
    }
    
    // Generate prompt and call LLM
    const prompt = getAnalysisPrompt(filePath, content);
    
    try {
      const response = await this.llmClient.complete(prompt);
      return parseAnalysisResponse(response, filePath, fallbackType);
    } catch (error) {
      console.error(`Failed to analyze ${filePath}:`, error);
      
      // Return fallback analysis
      return {
        summary: `${detectLanguage(filePath)} file`,
        imports: [],
        exports: [],
        type: fallbackType,
      };
    }
  }
  
  /**
   * Analyze multiple files with progress reporting
   */
  async analyzeAll(
    files: string[],
    rootPath: string,
    concurrency: number = 5
  ): Promise<Map<string, AnalysisResult>> {
    const results = new Map<string, AnalysisResult>();
    const totalFiles = files.length;
    
    // Process files in batches for controlled concurrency
    for (let i = 0; i < totalFiles; i += concurrency) {
      const batch = files.slice(i, i + concurrency);
      
      const batchPromises = batch.map(async (filePath) => {
        try {
          const content = await fs.readFile(filePath, "utf-8");
          const analysis = await this.analyze(filePath, content);
          results.set(filePath, analysis);
        } catch (error) {
          console.error(`Error reading ${filePath}:`, error);
          const fallbackType = detectFileType(filePath);
          results.set(filePath, {
            summary: "Could not read file",
            imports: [],
            exports: [],
            type: fallbackType,
          });
        }
      });
      
      await Promise.all(batchPromises);
      
      // Report progress
      const processed = Math.min(i + concurrency, totalFiles);
      await progress.reportProgress("Analyzing files", processed, totalFiles);
    }
    
    return results;
  }
}

/**
 * Resolve an import path to an actual file path
 */
export function resolveImport(
  importPath: string,
  currentFile: string,
  rootPath: string,
  existingFiles: Set<string>
): string | null {
  // Skip external packages
  if (!importPath.startsWith(".") && !importPath.startsWith("/")) {
    return null;
  }
  
  // Resolve relative path
  const baseDir = path.dirname(currentFile);
  let resolved = path.resolve(baseDir, importPath);
  
  // If already matches an existing file, return it
  if (existingFiles.has(resolved)) {
    return resolved;
  }
  
  // Try common extensions if no extension provided
  const extensions = [
    "",
    ".ts",
    ".tsx",
    ".js",
    ".jsx",
    ".mjs",
    ".cjs",
    ".py",
    ".go",
    ".java",
    ".rs",
    "/index.ts",
    "/index.tsx",
    "/index.js",
    "/index.jsx",
  ];
  
  for (const ext of extensions) {
    const fullPath = resolved + ext;
    if (existingFiles.has(fullPath)) {
      return fullPath;
    }
  }
  
  // Return the base resolved path even if not found
  // (it might be a package or not indexed file)
  return null;
}
