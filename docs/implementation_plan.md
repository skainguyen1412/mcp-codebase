# 📋 Final Implementation Plan: Local Codebase Mentor MCP Server

## 🎯 Project Overview

**What we're building**: An MCP server that acts as an AI mentor for any codebase using dual-layer indexing:

-   **Manifest Layer**: Lightweight JSON with AI summaries + dependency graph
-   **Vector Layer**: Semantic search via embeddings

**Key Features**:

-   ✅ Universal language support (AI handles all languages)
-   ✅ Complete file coverage (code, tests, configs, docs)
-   ✅ Smart filtering (.gitignore + sensible defaults)
-   ✅ Progress reporting (simple status updates)
-   ✅ Generate tutorials with architecture diagrams
-   ✅ Semantic code search

---

## 📁 Project Structure

```
mcp-codebase/
├── src/
│   ├── index.ts                    # MCP server entry point
│   ├── tools/
│   │   ├── init.ts                 # init_codebase implementation
│   │   ├── tutorial.ts             # generate_tutorial implementation
│   │   └── search.ts               # search_codebase implementation
│   ├── core/
│   │   ├── crawler.ts              # File system walker (.gitignore aware)
│   │   ├── analyzer.ts             # LLM-based file analysis (summary + imports + exports)
│   │   ├── manifest.ts             # Manifest CRUD operations
│   │   └── vectorIndex.ts          # LlamaIndex integration
│   ├── utils/
│   │   ├── fileFilter.ts           # Smart file filtering logic
│   │   ├── languageDetect.ts       # Language/file type detection
│   │   ├── progress.ts             # Simple progress reporter
│   │   └── git.ts                  # Git metadata extraction
│   ├── prompts/
│   │   ├── analyze.ts              # Universal file analysis prompt
│   │   └── curriculum.ts           # Tutorial generation prompt
│   └── types/
│       ├── manifest.ts             # Manifest type definitions
│       └── mcp.ts                  # MCP tool interfaces
├── package.json
├── tsconfig.json
├── README.md
└── docs/
    └── plan.md
```

---

## 🔧 Technology Stack

**Simplified Approach**: Let the AI handle code parsing! No need for tree-sitter - the LLM can understand any language and extract imports/exports during summarization.

```json
{
    "dependencies": {
        "@modelcontextprotocol/sdk": "latest",
        "llamaindex": "latest",
        "ignore": "^5.3.0",
        "fast-glob": "^3.3.0",
        "simple-git": "^3.22.0"
    },
    "devDependencies": {
        "typescript": "^5.3.0",
        "@types/node": "^20.0.0",
        "tsx": "^4.7.0"
    }
}
```

**Key Simplification**: Removed all tree-sitter dependencies. We'll use a single LLM call per file to get summary + imports + exports all at once.

---

## 📐 Data Structures

### Core Types

```typescript
// File type classification
type FileType =
    | "code" // .ts, .py, .java, .go, .rs, etc.
    | "test" // .test.ts, _test.py, .spec.js
    | "config" // package.json, tsconfig.json, .env
    | "doc" // .md, .txt, README
    | "build" // Dockerfile, Makefile, .yml
    | "style" // .css, .scss, .less
    | "markup" // .html, .jsx, .tsx
    | "script" // .sh, .bash
    | "data" // .json, .yaml, .xml (data files)
    | "other"; // Everything else

// Individual file node
interface FileNode {
    path: string; // Absolute path
    relativePath: string; // Relative to repo root
    summary: string; // AI-generated summary
    imports: string[]; // Imported files/modules
    exports: string[]; // Exported symbols
    language: string; // "TypeScript", "Python", etc.
    type: FileType; // File category
    size: number; // Bytes
    linesOfCode?: number; // For code files
    metadata: {
        isEntryPoint?: boolean; // main.ts, index.ts, app.py
        hasTests?: boolean; // If corresponding test exists
        testedBy?: string[]; // Related test files
    };
}

// Dependency graph
interface DependencyGraph {
    nodes: string[]; // All file paths
    edges: Array<{
        from: string; // Source file
        to: string; // Target file
        type: "import" | "test"; // Relationship type
    }>;
}

// Complete manifest
interface RepoManifest {
    version: string; // Schema version (e.g., "1.0.0")
    projectName: string; // From package.json or folder name
    rootPath: string; // Absolute repo root
    generatedAt: string; // ISO timestamp
    files: FileNode[]; // All indexed files
    dependencyGraph: DependencyGraph;
    stats: {
        totalFiles: number;
        totalSize: number;
        byLanguage: Record<string, number>;
        byType: Record<FileType, number>;
        entryPoints: string[]; // Main files
    };
    git?: {
        branch: string;
        commit: string;
        remote?: string;
    };
}
```

---

## 🚀 Detailed Implementation Phases

### **Phase 1: Project Foundation**

**Goal**: Set up the basic MCP server structure

**Tasks**:

1. Initialize Node.js/TypeScript project
2. Install dependencies
3. Create MCP server with SDK
4. Define three tool schemas:
    - `init_codebase(rootPath: string)`
    - `generate_tutorial(rootPath: string, focus_topic?: string)`
    - `search_codebase(rootPath: string, query: string)`
5. Set up build/dev scripts
6. Create type definitions

**Key Files**:

-   `package.json` - Dependencies and scripts
-   `tsconfig.json` - TypeScript config (strict mode)
-   `src/index.ts` - MCP server initialization
-   `src/types/manifest.ts` - Core type definitions

**Validation**: Server starts, registers tools (empty handlers)

---

### **Phase 2: Smart File Crawler**

**Goal**: Recursively scan directories with intelligent filtering

**Implementation** (`src/core/crawler.ts`):

```typescript
interface CrawlerOptions {
    rootPath: string;
    respectGitignore: boolean;
    maxFileSize?: number; // null = no limit
}

interface CrawlerResult {
    files: string[]; // Absolute paths
    totalSize: number;
    skipped: string[]; // Files skipped (binary, etc.)
}

class CodebaseCrawler {
    async crawl(options: CrawlerOptions): Promise<CrawlerResult>;
}
```

**Logic**:

1. Load `.gitignore` if exists (using `ignore` library)
2. Apply default exclusions:
    - `.git/`, `node_modules/`, `.next/`, `dist/`, `build/`
    - `coverage/`, `.vscode/`, `.idea/`
    - `*.log`, `*.lock`, `package-lock.json`
3. Recursively walk directory
4. For each file:
    - Check against gitignore patterns
    - Detect if binary (skip images, PDFs, executables)
    - Include all text files (code, configs, docs, tests)
5. Return list of text file paths

**Edge Cases**:

-   Symlinks: Follow once, detect cycles
-   Hidden files: Include (like `.env.example`, `.eslintrc`)
-   Large files: Include all (per your requirement)

**Validation**: Test on real repos, verify gitignore respect

---

### **Phase 3: Language Detection & File Classification**

**Goal**: Identify language and categorize every file

**Implementation** (`src/utils/languageDetect.ts`):

```typescript
function detectLanguage(filePath: string): string {
    // Extension mapping
    const ext = path.extname(filePath);
    return LANGUAGE_MAP[ext] || "Unknown";
}

function detectFileType(filePath: string): FileType {
    const basename = path.basename(filePath);
    const ext = path.extname(filePath);

    // Test files (highest priority)
    if (
        basename.includes(".test.") ||
        basename.includes(".spec.") ||
        basename.includes("_test.") ||
        filePath.includes("/__tests__/") ||
        filePath.includes("/test/")
    ) {
        return "test";
    }

    // Config files
    const CONFIG_FILES = [
        "package.json",
        "tsconfig.json",
        "Cargo.toml",
        ".env",
        ".env.example",
        "Dockerfile",
        "docker-compose.yml",
        "webpack.config.js",
    ];
    if (CONFIG_FILES.includes(basename)) return "config";

    // Extension-based
    if ([".json", ".yaml", ".yml", ".toml"].includes(ext)) return "config";
    if ([".md", ".txt", ".rst"].includes(ext)) return "doc";
    if ([".css", ".scss", ".sass", ".less"].includes(ext)) return "style";
    if ([".sh", ".bash", ".zsh"].includes(ext)) return "script";
    if (basename === "Makefile") return "build";

    // Default to code
    return "code";
}
```

**Validation**: Test on diverse file sets

---

### **Phase 4: AI-Powered File Analyzer** ✨ SIMPLIFIED!

**Goal**: Let the LLM analyze each file to extract summary, imports, and exports in ONE call

**Why this is better**:

-   ✅ No tree-sitter complexity
-   ✅ Universal language support automatically
-   ✅ Single LLM call per file (instead of parse → then summarize)
-   ✅ AI understands context better than regex

**Implementation** (`src/core/analyzer.ts`):

```typescript
interface AnalysisResult {
    summary: string;
    imports: string[]; // Local file imports only
    exports: string[]; // Key exports
    type: FileType; // AI-detected file type
}

class FileAnalyzer {
    constructor(private mcpClient: MCPClient) {}

    async analyze(filePath: string, content: string): Promise<AnalysisResult>;
}
```

**Universal Prompt** (`src/prompts/analyze.ts`):

```typescript
const UNIVERSAL_ANALYSIS_PROMPT = (filePath: string, content: string) => `
You are analyzing a code file to create a codebase index.

File: ${filePath}

Analyze this file and provide:

1. **Summary**: ONE sentence describing what this file does
2. **Imports**: List ONLY local file imports (relative paths like ./auth, ../utils/helper)
   - EXCLUDE external packages (react, lodash, express, etc.)
   - Include file extensions if present
   - Comma-separated list or "none"
3. **Exports**: List key functions/classes/variables exported (max 5)
   - Comma-separated list or "none"
4. **Type**: Classify as: code, test, config, doc, build, style, markup, script, data, or other

Format EXACTLY as:
Summary: [one sentence]
Imports: [./file1.ts, ../file2.py, ...] or "none"
Exports: [function1, Class2, CONSTANT3] or "none"
Type: [one of the types above]

File content:
${content}
`;
```

**Parser Implementation**:

```typescript
async analyze(filePath: string, content: string): Promise<AnalysisResult> {
    const prompt = UNIVERSAL_ANALYSIS_PROMPT(filePath, content);

    // Single LLM call gets everything!
    const response = await this.mcpClient.callTool({
        name: "ask_llm",
        arguments: { prompt }
    });

    return this.parseResponse(response.text, filePath);
}

private parseResponse(text: string, filePath: string): AnalysisResult {
    const summaryMatch = text.match(/Summary:\s*(.+)/i);
    const importsMatch = text.match(/Imports:\s*(.+)/i);
    const exportsMatch = text.match(/Exports:\s*(.+)/i);
    const typeMatch = text.match(/Type:\s*(\w+)/i);

    // Parse imports
    const importsStr = importsMatch?.[1] || "none";
    const imports = importsStr.toLowerCase() === "none"
        ? []
        : importsStr.split(',').map(i => i.trim()).filter(Boolean);

    // Parse exports
    const exportsStr = exportsMatch?.[1] || "none";
    const exports = exportsStr.toLowerCase() === "none"
        ? []
        : exportsStr.split(',').map(e => e.trim()).filter(Boolean);

    return {
        summary: summaryMatch?.[1] || "No summary available",
        imports,
        exports,
        type: (typeMatch?.[1] as FileType) || detectFileType(filePath) // Fallback
    };
}
```

**Import Resolution** (still needed for dependency graph):

```typescript
function resolveImport(
    importPath: string,
    currentFile: string,
    rootPath: string
): string | null {
    if (!importPath.startsWith(".")) {
        return null; // External package, ignore
    }

    // Resolve relative path
    const resolved = path.resolve(path.dirname(currentFile), importPath);

    // Try common extensions if no extension provided
    const extensions = [
        "",
        ".ts",
        ".tsx",
        ".js",
        ".jsx",
        ".py",
        ".go",
        ".java",
    ];
    for (const ext of extensions) {
        const fullPath = resolved + ext;
        if (fs.existsSync(fullPath)) {
            return fullPath;
        }
    }

    return resolved; // Return as-is if can't resolve
}
```

**Validation**: Test on diverse files, verify LLM extracts imports correctly

---

### **Phase 5: MERGED INTO PHASE 4!** ✨

**This phase is now obsolete!** We combined parsing and summarization into a single AI-powered analysis step (Phase 4).

Instead of:

1. Parse file with tree-sitter → get imports/exports
2. Call LLM → get summary

We now do:

1. Call LLM once → get summary + imports + exports + file type

**Benefits**:

-   ✅ Fewer LLM calls (same number, but simpler flow)
-   ✅ Less code to maintain
-   ✅ No tree-sitter complexity
-   ✅ Universal language support

**Progress Tracking** (moved to Phase 4):

```typescript
// In the main init loop
for (let i = 0; i < files.length; i++) {
    const file = files[i];

    // Update progress
    await reportProgress(
        `Analyzing ${i + 1}/${files.length}: ${path.basename(file)}`
    );

    const content = await fs.readFile(file, "utf-8");
    const analysis = await analyzer.analyze(file, content);

    analysisResults.set(file, analysis);
}
```

---

### **Phase 6: Manifest Builder**

**Goal**: Aggregate all data into structured manifest

**Implementation** (`src/core/manifest.ts`):

```typescript
class ManifestBuilder {
    private files: FileNode[] = [];
    private rootPath: string;

    async build(
        crawlerResult: CrawlerResult,
        analysisResults: Map<string, AnalysisResult>
    ): Promise<RepoManifest>;

    async save(manifest: RepoManifest, outputPath: string): Promise<void>;

    async load(manifestPath: string): Promise<RepoManifest>;
}
```

**Build Logic**:

```typescript
async build(
    crawlerResult: CrawlerResult,
    analysisResults: Map<string, AnalysisResult>
): Promise<RepoManifest> {
  // 1. Create FileNodes (simplified - everything from analysis!)
  for (const filePath of crawlerResult.files) {
    const analysis = analysisResults.get(filePath);

    this.files.push({
      path: filePath,
      relativePath: path.relative(this.rootPath, filePath),
      summary: analysis.summary,
      imports: analysis.imports,
      exports: analysis.exports,
      language: detectLanguage(filePath),
      type: analysis.type, // AI-detected type
      size: (await fs.stat(filePath)).size,
      linesOfCode: this.countLines(filePath),
      metadata: this.buildMetadata(filePath, analysis)
    });
  }

  // 2. Build dependency graph
  const graph = this.buildDependencyGraph();

  // 3. Gather stats
  const stats = this.calculateStats();

  // 4. Get git info
  const git = await this.getGitInfo();

  // 5. Assemble manifest
  return {
    version: "1.0.0",
    projectName: await this.detectProjectName(),
    rootPath: this.rootPath,
    generatedAt: new Date().toISOString(),
    files: this.files,
    dependencyGraph: graph,
    stats,
    git
  };
}
```

**Dependency Graph**:

```typescript
buildDependencyGraph(): DependencyGraph {
  const nodes = this.files.map(f => f.relativePath);
  const edges = [];

  for (const file of this.files) {
    for (const imp of file.imports) {
      // Resolve import to actual file
      const targetFile = this.resolveImport(imp, file.path);

      if (targetFile) {
        edges.push({
          from: file.relativePath,
          to: path.relative(this.rootPath, targetFile),
          type: "import"
        });
      }
    }

    // Link tests to tested files
    if (file.type === 'test') {
      const testedFile = this.guessTestedFile(file.path);
      if (testedFile) {
        edges.push({
          from: file.relativePath,
          to: testedFile,
          type: "test"
        });
      }
    }
  }

  return { nodes, edges };
}
```

**Git Integration**:

```typescript
async getGitInfo(): Promise<GitInfo | undefined> {
  try {
    const git = simpleGit(this.rootPath);
    const branch = await git.branchLocal();
    const log = await git.log({ maxCount: 1 });
    const remotes = await git.getRemotes(true);

    return {
      branch: branch.current,
      commit: log.latest?.hash || '',
      remote: remotes.find(r => r.name === 'origin')?.refs.fetch
    };
  } catch {
    return undefined; // Not a git repo
  }
}
```

**Persistence**:

```typescript
async save(manifest: RepoManifest, outputPath: string): Promise<void> {
  const json = JSON.stringify(manifest, null, 2);
  await fs.writeFile(outputPath, json, 'utf-8');
}
```

**Validation**: Ensure manifest is valid JSON, can be reloaded

---

### **Phase 7: Vector Index**

**Goal**: Create semantic search capability with LlamaIndex

**Implementation** (`src/core/vectorIndex.ts`):

```typescript
class VectorIndexBuilder {
    async build(manifest: RepoManifest, rootPath: string): Promise<void>;

    async search(query: string, indexPath: string): Promise<SearchResult[]>;
}
```

**Chunking Strategy**:

```typescript
async build(manifest: RepoManifest, rootPath: string): Promise<void> {
  const documents = [];

  for (const file of manifest.files) {
    const content = await fs.readFile(file.path, 'utf-8');
    const chunks = await this.chunkFile(content, file);

    for (const chunk of chunks) {
      documents.push(new Document({
        text: chunk.content,
        metadata: {
          filePath: file.relativePath,
          fileType: file.type,
          language: file.language,
          summary: file.summary,
          chunkType: chunk.type,
          startLine: chunk.startLine,
          endLine: chunk.endLine
        }
      }));
    }
  }

  // Create index
  const index = await VectorStoreIndex.fromDocuments(documents);

  // Persist
  await index.storageContext.persist(path.join(rootPath, '.mcp_index'));
}
```

**Chunking Logic** (Simplified - No tree-sitter):

```typescript
async chunkFile(content: string, file: FileNode): Promise<Chunk[]> {
  if (file.type === 'code' || file.type === 'test') {
    // Simple line-based chunking with overlap
    return this.chunkByLines(content, 100, 20); // 100 lines per chunk, 20 line overlap
  }

  if (file.type === 'doc') {
    return this.chunkByParagraph(content);
  }

  // Config/other: smaller chunks
  return this.chunkByLines(content, 50, 10);
}

private chunkByLines(content: string, linesPerChunk: number, overlap: number = 0): Chunk[] {
  const lines = content.split('\n');
  const chunks: Chunk[] = [];

  for (let i = 0; i < lines.length; i += (linesPerChunk - overlap)) {
    const chunkLines = lines.slice(i, i + linesPerChunk);
    chunks.push({
      content: chunkLines.join('\n'),
      type: 'section',
      startLine: i,
      endLine: Math.min(i + linesPerChunk, lines.length)
    });
  }

  return chunks;
}

private chunkByParagraph(content: string): Chunk[] {
  const paragraphs = content.split(/\n\n+/);
  return paragraphs.map((para, idx) => ({
    content: para,
    type: 'paragraph',
    startLine: -1, // Not tracked for docs
    endLine: -1
  }));
}
```

**Why simpler chunking works**:

-   ✅ Line-based chunking with overlap captures context
-   ✅ Vector embeddings handle semantic similarity anyway
-   ✅ No language-specific parsing needed
-   ✅ Easier to maintain and debug

**Search Implementation**:

```typescript
async search(query: string, indexPath: string): Promise<SearchResult[]> {
  // Load index
  const storageContext = await storageContextFromDefaults({
    persistDir: indexPath
  });
  const index = await VectorStoreIndex.init({ storageContext });

  // Query
  const queryEngine = index.asQueryEngine({ similarityTopK: 5 });
  const response = await queryEngine.query({ query });

  // Format results
  return response.sourceNodes.map(node => ({
    content: node.text,
    filePath: node.metadata.filePath,
    fileType: node.metadata.fileType,
    summary: node.metadata.summary,
    score: node.score
  }));
}
```

**Validation**: Test search on indexed repo

---

### **Phase 8: Init Tool (Integration)**

**Goal**: Wire all components together

**Implementation** (`src/tools/init.ts`):

```typescript
async function initCodebase(rootPath: string): Promise<string> {
    // Validate
    if (!(await fs.pathExists(rootPath))) {
        throw new Error(`Path does not exist: ${rootPath}`);
    }

    // 1. Crawl
    await reportProgress("Phase 1/4: Crawling directory...");
    const crawlerResult = await new CodebaseCrawler().crawl({
        rootPath,
        respectGitignore: true,
    });
    await reportProgress(`Found ${crawlerResult.files.length} files`);

    // 2. Analyze files (AI does summary + imports + exports in ONE call!)
    await reportProgress(
        "Phase 2/4: Analyzing files with AI (this may take a while)..."
    );
    const analyzer = new FileAnalyzer(mcpClient);
    const analysisResults = new Map();

    for (let i = 0; i < crawlerResult.files.length; i++) {
        const file = crawlerResult.files[i];
        await reportProgress(
            `Analyzing ${i + 1}/${crawlerResult.files.length}: ${path.basename(
                file
            )}`
        );

        const content = await fs.readFile(file, "utf-8");
        const analysis = await analyzer.analyze(file, content);

        analysisResults.set(file, analysis);
    }

    // 3. Build manifest
    await reportProgress("Phase 3/4: Building manifest...");
    const builder = new ManifestBuilder(rootPath);
    const manifest = await builder.build(crawlerResult, analysisResults);
    await builder.save(manifest, path.join(rootPath, ".mcp_manifest.json"));
    await reportProgress(
        `Manifest saved (${(JSON.stringify(manifest).length / 1024).toFixed(
            0
        )} KB)`
    );

    // 4. Create vector index
    await reportProgress("Phase 4/4: Creating vector index...");
    await new VectorIndexBuilder().build(manifest, rootPath);
    await reportProgress("Vector index saved");

    // Return summary
    return formatCompletionSummary(manifest);
}

function formatCompletionSummary(manifest: RepoManifest): string {
    return `
✓ Initialization Complete!

Summary:
- Total Files: ${manifest.stats.totalFiles}
- Languages: ${Object.entries(manifest.stats.byLanguage)
        .map(([k, v]) => `${k} (${v})`)
        .join(", ")}
- File Types: ${Object.entries(manifest.stats.byType)
        .map(([k, v]) => `${k} (${v})`)
        .join(", ")}
- Dependencies: ${manifest.dependencyGraph.edges.length} relationships mapped
- Manifest: ${path.join(manifest.rootPath, ".mcp_manifest.json")}
- Vector Index: ${path.join(manifest.rootPath, ".mcp_index")}

Ready to use generate_tutorial and search_codebase!
  `.trim();
}
```

**Validation**: Run on test repo, verify output files created

---

### **Phase 9: Tutorial Generator**

**Goal**: Generate structured learning curriculum

**Implementation** (`src/tools/tutorial.ts`):

```typescript
async function generateTutorial(
    rootPath: string,
    focusTopic?: string
): Promise<string> {
    // Load manifest
    const manifestPath = path.join(rootPath, ".mcp_manifest.json");
    if (!(await fs.pathExists(manifestPath))) {
        throw new Error("Manifest not found. Run init_codebase first.");
    }

    const manifest = await new ManifestBuilder(rootPath).load(manifestPath);

    // Build project map
    const projectMap = buildProjectMap(manifest, focusTopic);

    // Generate curriculum
    const prompt = buildCurriculumPrompt(manifest, projectMap, focusTopic);
    const tutorial = await mcpClient.callTool({
        name: "ask_llm",
        arguments: { prompt },
    });

    return tutorial.text;
}

function buildProjectMap(manifest: RepoManifest, focusTopic?: string): string {
    let files = manifest.files;

    // Filter by focus topic if provided
    if (focusTopic) {
        files = files.filter(
            (f) =>
                f.summary.toLowerCase().includes(focusTopic.toLowerCase()) ||
                f.relativePath.toLowerCase().includes(focusTopic.toLowerCase())
        );
    }

    // Format as compact list
    return files
        .map(
            (f) =>
                `- ${f.relativePath} (${f.language}, ${f.type}): ${f.summary}`
        )
        .join("\n");
}

function buildCurriculumPrompt(
    manifest: RepoManifest,
    projectMap: string,
    focusTopic?: string
): string {
    return `
You are a senior software engineer creating an onboarding tutorial for a codebase.

PROJECT INFO:
- Name: ${manifest.projectName}
- Total Files: ${manifest.stats.totalFiles}
- Languages: ${Object.keys(manifest.stats.byLanguage).join(", ")}
${
    manifest.git
        ? `- Git Branch: ${manifest.git.branch} (${manifest.git.commit.slice(
              0,
              7
          )})`
        : ""
}

PROJECT MAP (file summaries):
${projectMap}

DEPENDENCY GRAPH:
${formatDependencyGraph(manifest.dependencyGraph)}

${
    focusTopic
        ? `FOCUS: Create a tutorial specifically about "${focusTopic}"`
        : ""
}

Create a comprehensive "Zero to Hero" tutorial with the following structure:

# 🎓 ${manifest.projectName} - Learning Guide

## 📋 Overview
[1-2 paragraphs explaining what this project does, based on the files and their summaries]

## 🏗️ Architecture
[Mermaid.js diagram showing key files and their relationships]
\`\`\`mermaid
graph TD
    [Use the dependency graph to show connections]
\`\`\`

## 📚 Learning Path

### Chapter 1: Foundation & Setup
[Config files, environment setup, dependencies]

### Chapter 2: Core Models & Types
[Files with minimal dependencies - the building blocks]

### Chapter 3: Business Logic
[Services, utilities, core algorithms]

### Chapter 4: Integration & Entry Points
[Main files, API routes, application setup]

### Chapter 5: Testing & Quality
[Test files and what they reveal about the system]

## 🔍 Key Insights
[Important patterns, architectural decisions, etc. based on the codebase structure]

IMPORTANT RULES:
1. DO NOT hallucinate code - use ONLY the summaries provided
2. Base your explanations on the actual file summaries and dependency graph
3. For each file mentioned, explain WHY it exists and how it fits into the bigger picture
4. Include specific file paths in your explanations
5. Make the Mermaid diagram readable (max 15-20 nodes, show only key relationships)
6. Highlight entry points, config files, and test coverage

Generate the tutorial now:
  `.trim();
}

function formatDependencyGraph(graph: DependencyGraph): string {
    // Show sample of key dependencies
    const importEdges = graph.edges.filter((e) => e.type === "import");
    const sample = importEdges.slice(0, 20);

    return sample.map((e) => `${e.from} → ${e.to}`).join("\n");
}
```

**Validation**: Test on various repos, check Mermaid diagram quality

---

### **Phase 10: Search Tool**

**Goal**: Semantic code search

**Implementation** (`src/tools/search.ts`):

````typescript
async function searchCodebase(
    rootPath: string,
    query: string
): Promise<string> {
    const indexPath = path.join(rootPath, ".mcp_index");

    if (!(await fs.pathExists(indexPath))) {
        throw new Error("Index not found. Run init_codebase first.");
    }

    // Search
    const results = await new VectorIndexBuilder().search(query, indexPath);

    // Format results
    return formatSearchResults(results, query);
}

function formatSearchResults(results: SearchResult[], query: string): string {
    if (results.length === 0) {
        return `No results found for: "${query}"`;
    }

    let output = `Found ${results.length} relevant sections for: "${query}"\n\n`;

    for (let i = 0; i < results.length; i++) {
        const result = results[i];
        output += `### ${i + 1}. ${result.filePath}\n`;
        output += `**Type**: ${
            result.fileType
        } | **Score**: ${result.score.toFixed(2)}\n`;
        output += `**Context**: ${result.summary}\n\n`;
        output += "```\n";
        output += result.content;
        output += "\n```\n\n";
    }

    return output;
}
````

**Validation**: Test searches on indexed repo

---

### **Phase 11: Testing & Polish**

**Test Suite**:

1. **Small Repo** (~20 files): Simple Express app
2. **Medium Repo** (~200 files): Next.js app
3. **Large Repo** (~1000 files): Open source project
4. **Multi-language**: Repo with JS + Python + Go

**Validation Checklist**:

-   [ ] Init completes successfully
-   [ ] Manifest is valid JSON
-   [ ] Vector index is created
-   [ ] Tutorial generates valid Mermaid diagrams
-   [ ] Tutorial is coherent and accurate
-   [ ] Search returns relevant results
-   [ ] Progress updates work
-   [ ] Git info extracted correctly
-   [ ] Test files are linked to source files
-   [ ] Config files are summarized appropriately

**Documentation**:

-   README with setup instructions
-   MCP tool usage examples
-   Troubleshooting guide
-   Architecture diagram

---

## 📊 Progress Reporting Strategy

**Simple Chunked Responses**:

```typescript
class ProgressReporter {
    async report(message: string): Promise<void> {
        // For MCP, we can return intermediate text responses
        // This is simpler than logging and guaranteed to work
        console.log(message); // Shows in Cursor's output
    }
}

// Usage in init
await progress.report("Phase 1/5: Crawling...");
await progress.report(`Found ${files.length} files`);
await progress.report("Phase 2/5: Parsing dependencies...");
await progress.report("Phase 3/5: Summarizing files...");

for (let i = 0; i < files.length; i++) {
    if (i % 10 === 0) {
        // Report every 10 files
        await progress.report(
            `Progress: ${i}/${files.length} files summarized`
        );
    }
}
```

---

## 🎯 Success Criteria

The implementation will be considered complete when:

1. **Init Tool**:

    - ✅ Crawls repos of any size
    - ✅ Respects .gitignore
    - ✅ AI extracts summaries, imports, and exports for ALL languages
    - ✅ Creates valid manifest and vector index
    - ✅ Shows progress during execution

2. **Tutorial Tool**:

    - ✅ Loads manifest
    - ✅ Generates coherent tutorial
    - ✅ Creates valid Mermaid diagrams
    - ✅ Covers all file types (code, tests, configs)
    - ✅ Respects focus_topic filter

3. **Search Tool**:

    - ✅ Returns relevant code snippets
    - ✅ Includes context (file summaries)
    - ✅ Ranks results by relevance

4. **General**:
    - ✅ Works with Cursor via MCP
    - ✅ No API keys required
    - ✅ Handles errors gracefully
    - ✅ Well-documented

---

## 📝 Development Timeline

**Estimated: 5-7 days** (Reduced thanks to simplification!)

-   **Days 1-2**: Foundation + Crawler + File Detection
-   **Day 3**: AI-Powered Analyzer (replaces parser + summarizer)
-   **Days 4-5**: Manifest + Vector Index + Init Tool
-   **Day 6**: Tutorial + Search Tools
-   **Day 7**: Testing, Bug Fixes, Polish, Documentation

---

## 🤔 Final Considerations

### **Performance Expectations**

For a typical 500-file repository:

-   **Crawl**: <1 second
-   **AI Analysis**: ~8-10 minutes (500 × ~1 sec per LLM call)
-   **Manifest**: <1 second
-   **Vector Index**: ~30 seconds
-   **Total**: ~11 minutes

For 5000-file repo: ~2 hours (mostly AI analysis)

**Note**: Same total time, but simpler architecture!

This is acceptable for a one-time initialization.

### **Storage Requirements**

For 500-file repo (~50MB source):

-   **Manifest**: ~100-200 KB (very lightweight)
-   **Vector Index**: ~5-10 MB (embeddings)
-   **Total overhead**: ~10 MB (~20% of source)

### **Limitations to Document**

1. **LLM Dependency**: Init requires Cursor to be running
2. **No Incremental Updates**: Must re-run full init (future enhancement)
3. **Binary Files**: Skipped (images, PDFs, etc.)
4. **Very Large Files**: May hit LLM context limits (>100K tokens)
5. **Import Detection Accuracy**: Relies on LLM to distinguish local vs external imports (generally very accurate)
