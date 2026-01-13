---

# 🚀 Project: Local Codebase Mentor (MCP Server)

## 1. Executive Summary

This project is a **Model Context Protocol (MCP) Server** designed to run locally on a developer's machine. Its primary goal is to act as an "AI Mentor" for any codebase.

Unlike standard RAG tools that simply search for code snippets, this system employs a **"Dual-Layer Indexing Strategy"** to solve the "Large Repo Context" problem. It features an initialization phase that pre-processes the codebase to enable two distinct capabilities:

1. **The Architect:** Generates structured, step-by-step "Zero to Hero" tutorials with architecture graphs (Mermaid.js).
2. **The Librarian:** Performs high-speed semantic search for specific logic inquiries.

---

## 2. Architecture: The "Init-Once, Use-Forever" Strategy

To handle large repositories without overflowing the LLM context window, we separate the workflow into an **Initialization Phase** (heavy processing) and an **Interaction Phase** (instant response).

### The Data Layers

1. **Layer A: The Global Manifest (`.mcp_manifest.json`)**

- **Purpose:** Used for **Tutorials & Graph Generation**.
- **Content:** A lightweight JSON file containing AI-generated summaries (1-2 sentences) of every file, plus dependency metadata (imports/exports).
- **Size:** Extremely small (~2-5% of original code size), allowing the _entire_ project structure to fit into a single LLM prompt.

2. **Layer B: The Vector Index (`.mcp_index/`)**

- **Purpose:** Used for **Deep Search & Debugging**.
- **Content:** High-dimensional vector embeddings of code chunks.
- **Tech:** LlamaIndex (Local Vector Store).

---

## 3. Tool Definitions (MCP Interface)

The server will expose three primary tools to the AI Client (Claude/Cursor):

### 🛠️ Tool 1: `init_codebase`

- **Description:** Scans the local directory, generates summaries for files, builds the dependency graph, creates vector embeddings, and persists everything to disk.
- **Input:** `rootPath` (string).
- **Behavior:** Long-running process (User waits once).

### 🛠️ Tool 2: `generate_tutorial`

- **Description:** Acts as a course creator. Uses the **Manifest** to understand the full project structure and generates a markdown tutorial with Mermaid graphs.
- **Input:** `rootPath` (string), `focus_topic` (optional string).

### 🛠️ Tool 3: `search_codebase`

- **Description:** Performs a semantic vector search to find specific code logic or implementation details.
- **Input:** `query` (string).

---

## 4. Technical Implementation Plan

### Stack

- **Runtime:** Node.js (TypeScript).
- **Framework:** `@modelcontextprotocol/sdk`.
- **RAG Engine:** `LlamaIndex.TS`.
- **Parsing (Optional but recommended):** `ts-morph` (for accurate TypeScript dependency extraction) or `tree-sitter`.
- **LLM for Summarization:** `gpt-4o-mini` (Fast & Cheap).
- **LLM for Generation:** Delegated to the Client (Claude 3.5 Sonnet / GPT-4o).

### Data Structures

```typescript
// Type definitions for the Manifest
interface FileNode {
  path: string; // e.g., "src/services/auth.ts"
  summary: string; // "Handles JWT issuance and validation."
  imports: string[]; // ["src/models/User.ts", "src/utils/crypto.ts"]
  type: "code" | "config" | "doc";
}

interface RepoManifest {
  projectName: string;
  generatedAt: string;
  files: FileNode[];
}
```

---

## 5. Workflow Logic

### Phase A: The Initialization (`init_codebase`)

1. **Crawl:** Recursively scan `rootPath`. Ignore `.git`, `node_modules`, `dist`, `test`.
2. **Analysis Loop (Parallel Processing):**

- **Step 2a (AST Parsing):** Use Regex or `ts-morph` to extract imports. This builds the "Edges" of our graph.
- **Step 2b (Summarization):** Send the file content to a cheap LLM (`gpt-4o-mini`) with the prompt: _"Summarize the role of this file in 1 sentence. List key classes exported."_

3. **Manifest Creation:** Aggregate all summaries and import data into `repo_manifest.json`.
4. **Vector Embedding:** Use LlamaIndex to chunk files and save vectors to `.mcp_index`.

### Phase B: The Tutorial Generation (`generate_tutorial`)

**Problem:** How to generate a tutorial for a 1GB repo?
**Solution:** Do not read the code. Read the **Manifest**.

1. **Load Manifest:** Read `repo_manifest.json`.
2. **Construct Context:**

```text
PROJECT MAP:
- src/auth.ts (Summary: Handles Login. Imports: User.ts)
- src/db.ts (Summary: Connection to Postgres.)
... (All files)

```

3. **The "Curriculum" Prompt:**
   > "You are a Senior Developer creating an onboarding course.
   > Based on the PROJECT MAP above (do not hallucinate code):
   >
   > 1. **Overview:** What is this project?
   > 2. **Architecture:** Generate a `mermaid` graph showing how files connect based on the imports.
   > 3. **Curriculum:** Create a 3-Chapter Tutorial.
   >
   > - _Chapter 1: The Core Models_ (Start with files that have no imports).
   > - _Chapter 2: The Logic_ (Services/Controllers).
   > - _Chapter 3: The Entry Point_ (Main/App).
   >   For each file mentioned, explain WHY it exists based on its summary."

### Phase C: The Search (`search_codebase`)

1. **Load Index:** `StorageContext.fromDefaults({ persistDir: ".mcp_index" })`.
2. **Query:** `index.asQueryEngine().query(user_question)`.
3. **Return:** The raw code snippets relevant to the question.

---

## 6. Development Roadmap (Checklist)

- [ ] **Day 1: Scaffold & Tools**
- Initialize MCP TypeScript project.
- Define `init`, `tutorial`, `search` tool schemas.

- [ ] **Day 2: The Crawler & Summarizer**
- Implement file walking logic.
- Connect to OpenAI API (`gpt-4o-mini`) to generate file summaries.
- Save/Load `repo_manifest.json`.

- [ ] **Day 3: LlamaIndex Integration**
- Implement `VectorStoreIndex` creation.
- Implement Local Persistence (Save/Load `.mcp_index`).

- [ ] **Day 4: Prompt Engineering**
- Design the "Curriculum Prompt" for the tutorial tool.
- Test Graph generation (Mermaid.js) reliability.

- [ ] **Day 5: Integration Testing**
- Run `init` on a medium-sized repo.
- Verify Tutorial quality via Claude Desktop.

---

## 7. Future Enhancements

- **Incremental Update:** When `init` is run again, only re-summarize files that have changed (based on file hash/timestamp) to save API costs.
- **Interactive Tutorial:** Allow the `tutorial` tool to output "Next Step" buttons to guide the user through the codebase interactively.
