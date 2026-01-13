# 🚀 Detailed Implementation Plan: Local Codebase Mentor (MCP Server)

## 🎯 Project Summary
An MCP server that acts as an AI mentor for any codebase. It uses a **Dual-Layer Indexing Strategy**:
- **Layer A (Manifest)**: Lightweight JSON containing AI-generated summaries and dependency metadata.
- **Layer B (Vector Index)**: High-dimensional embeddings of code chunks for semantic search.

---

## ✅ Updated Key Decisions
1. **Process everything** - No file size limits, include all files.
2. **Include test files** - Critical for understanding codebase behavior.
3. **Summarize config files** - Help users understand project setup.
4. **Show progress** - Real-time feedback during initialization.
5. **No manifest size limits** - Modern LLMs can handle large contexts.
6. **Universal language support** - AI models handle all languages; Tier 1 uses tree-sitter.
7. **Cursor Integration** - Use Cursor's configured LLM (Option A).
8. **Stateless** - Always start fresh for MVP (no resumability complexity yet).
9. **Persistence** - Store `.mcp_manifest.json` and `.mcp_index/` in the target repo root.

---

## 🏗️ Architecture Overview

### Init Process Flow
1. **Crawl**: Respect `.gitignore`, include all text files (code, tests, configs, docs).
2. **Parse**: Extract imports/exports using tree-sitter (Tier 1) or Regex (Tier 2).
3. **Summarize**: Sequential LLM calls via MCP to Cursor for every file.
4. **Manifest**: Aggregate data into `RepoManifest` and build dependency graph.
5. **Vector Index**: Semantic chunking and embedding using `LlamaIndex.TS`.

### Language Support
- **Tier 1 (AST)**: TS/JS, Python, Java, Go, Rust, C/C++, Ruby, PHP, C#.
- **Tier 2 (Regex/AI)**: Universal fallback for all other languages.

---

## 🛠️ MCP Tool Definitions

### 1. `init_codebase`
- **Description**: Scans the local directory, generates summaries, builds the dependency graph, creates vector embeddings.
- **Input**: `rootPath` (string).
- **Behavior**: Long-running process with progress updates.

### 2. `generate_tutorial`
- **Description**: Uses the Manifest to generate a markdown tutorial with Mermaid.js architecture diagrams.
- **Input**: `rootPath` (string), `focus_topic` (optional string).

### 3. `search_codebase`
- **Description**: Performs a semantic vector search to find specific code logic.
- **Input**: `rootPath` (string), `query` (string).

---

## 📐 Data Structures

```typescript
type FileType = "code" | "test" | "config" | "doc" | "build" | "style" | "markup" | "script" | "data" | "other";

interface FileNode {
  path: string;
  relativePath: string;
  summary: string;
  imports: string[];
  exports: string[];
  language: string;
  type: FileType;
  size: number;
  metadata: {
    isEntryPoint?: boolean;
    hasTests?: boolean;
    testedBy?: string[];
  };
}

interface RepoManifest {
  version: string;
  projectName: string;
  rootPath: string;
  generatedAt: string;
  files: FileNode[];
  dependencyGraph: {
    nodes: string[];
    edges: Array<{ from: string; to: string; type: "import" | "test" }>;
  };
  stats: {
    totalFiles: number;
    totalSize: number;
    byLanguage: Record<string, number>;
    byType: Record<FileType, number>;
  };
  git?: { branch: string; commit: string; remote?: string; };
}
```

---

## 🚀 Development Phases

### Phase 1: Foundation
- Scaffold MCP server, define tool schemas, and create type definitions.

### Phase 2: Universal Crawler
- Implement `.gitignore`-aware file walker with binary file detection.
- Implement language and type classification logic.

### Phase 3: Multi-Language Parser
- Set up tree-sitter for Tier 1 and Regex for Tier 2.
- Build dependency graph logic and resolve import paths.

### Phase 4: Intelligent Summarizer
- Design context-aware prompts for code, tests, and configs.
- Implement batch processing with progress reporting via simple status strings.

### Phase 5: Manifest & Vector Index
- Aggregate data into `RepoManifest`.
- Integrate `LlamaIndex.TS` with semantic chunking (function/class level).

### Phase 6: Tutorial Generator
- Design the "Curriculum" prompt (Chapter 1: Foundation ... Chapter 5: Testing).
- Implement Mermaid.js graph generation based on dependencies.

### Phase 7: Search Tool
- Implement search interface over the LlamaIndex vector store.
- Format results with snippets and file context.

---

## 📊 Expected Output Examples

### Tutorial Structure
1. **Overview**: Project purpose.
2. **Architecture Diagram**: Mermaid graph.
3. **Foundation**: Configs and setup.
4. **Core Models**: Building blocks.
5. **Logic**: Services and controllers.
6. **Integration**: Entry points.
7. **Testing**: How tests explain the system.

### Search Results
- Top 5 relevant chunks.
- File path + Summary context.
- Actual code snippets.
