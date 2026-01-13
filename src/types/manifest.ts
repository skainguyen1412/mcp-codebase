// File type classification
export type FileType =
  | "code"    // .ts, .py, .java, .go, .rs, etc.
  | "test"    // .test.ts, _test.py, .spec.js
  | "config"  // package.json, tsconfig.json, .env
  | "doc"     // .md, .txt, README
  | "build"   // Dockerfile, Makefile, .yml
  | "style"   // .css, .scss, .less
  | "markup"  // .html, .jsx, .tsx
  | "script"  // .sh, .bash
  | "data"    // .json, .yaml, .xml (data files)
  | "other";  // Everything else

// Individual file node
export interface FileNode {
  path: string;           // Absolute path
  relativePath: string;   // Relative to repo root
  summary: string;        // AI-generated summary
  imports: string[];      // Imported files/modules
  exports: string[];      // Exported symbols
  language: string;       // "TypeScript", "Python", etc.
  type: FileType;         // File category
  size: number;           // Bytes
  linesOfCode?: number;   // For code files
  metadata: {
    isEntryPoint?: boolean;  // main.ts, index.ts, app.py
    hasTests?: boolean;      // If corresponding test exists
    testedBy?: string[];     // Related test files
  };
}

// Dependency edge
export interface DependencyEdge {
  from: string;                    // Source file
  to: string;                      // Target file
  type: "import" | "test";         // Relationship type
}

// Dependency graph
export interface DependencyGraph {
  nodes: string[];                 // All file paths
  edges: DependencyEdge[];
}

// Git information
export interface GitInfo {
  branch: string;
  commit: string;
  remote?: string;
}

// Repository statistics
export interface RepoStats {
  totalFiles: number;
  totalSize: number;
  byLanguage: Record<string, number>;
  byType: Record<FileType, number>;
  entryPoints: string[];           // Main files
}

// Complete manifest
export interface RepoManifest {
  version: string;                 // Schema version (e.g., "1.0.0")
  projectName: string;             // From package.json or folder name
  rootPath: string;                // Absolute repo root
  generatedAt: string;             // ISO timestamp
  files: FileNode[];               // All indexed files
  dependencyGraph: DependencyGraph;
  stats: RepoStats;
  git?: GitInfo;
}

// Analysis result from AI
export interface AnalysisResult {
  summary: string;
  imports: string[];               // Local file imports only
  exports: string[];               // Key exports
  type: FileType;                  // AI-detected file type
}

// Crawler options
export interface CrawlerOptions {
  rootPath: string;
  respectGitignore: boolean;
  maxFileSize?: number;            // null = no limit
}

// Crawler result
export interface CrawlerResult {
  files: string[];                 // Absolute paths
  totalSize: number;
  skipped: string[];               // Files skipped (binary, etc.)
}

// Search result
export interface SearchResult {
  content: string;
  filePath: string;
  fileType: FileType;
  summary: string;
  score: number;
  startLine?: number;
  endLine?: number;
}

// Chunk for vector indexing
export interface Chunk {
  content: string;
  type: "section" | "paragraph" | "function" | "class";
  startLine: number;
  endLine: number;
}
