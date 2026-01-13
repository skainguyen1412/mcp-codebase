import path from "node:path";
import fs from "node:fs/promises";
import { RepoManifest, FileNode, Chunk, SearchResult, FileType } from "../types/manifest.js";
import { progress } from "../utils/progress.js";

// LlamaIndex imports - we'll use dynamic import to handle the ESM module
let llamaIndexLoaded = false;
let VectorStoreIndex: any;
let Document: any;
let storageContextFromDefaults: any;
let Settings: any;

/**
 * Load LlamaIndex dynamically
 */
async function loadLlamaIndex(): Promise<void> {
  if (llamaIndexLoaded) return;
  
  try {
    const llamaindex = await import("llamaindex");
    VectorStoreIndex = llamaindex.VectorStoreIndex;
    Document = llamaindex.Document;
    storageContextFromDefaults = llamaindex.storageContextFromDefaults;
    Settings = llamaindex.Settings;
    llamaIndexLoaded = true;
  } catch (error) {
    console.error("Failed to load LlamaIndex:", error);
    throw new Error("LlamaIndex is not available. Please ensure it is installed correctly.");
  }
}

/**
 * Vector index builder and search using LlamaIndex
 */
export class VectorIndexBuilder {
  private indexPath: string = "";
  
  /**
   * Build the vector index from a manifest
   */
  async build(manifest: RepoManifest, rootPath: string): Promise<void> {
    await loadLlamaIndex();
    
    this.indexPath = path.join(rootPath, ".mcp_index");
    
    await progress.report("Building vector index...");
    
    // Create documents from files
    const documents: any[] = [];
    const totalFiles = manifest.files.length;
    
    for (let i = 0; i < totalFiles; i++) {
      const file = manifest.files[i];
      
      if (i % 10 === 0) {
        await progress.reportProgress("Creating embeddings", i, totalFiles);
      }
      
      try {
        const content = await fs.readFile(file.path, "utf-8");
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
              endLine: chunk.endLine,
            },
          }));
        }
      } catch (error) {
        console.error(`Failed to process ${file.path}:`, error);
      }
    }
    
    await progress.report(`Created ${documents.length} document chunks`);
    
    if (documents.length === 0) {
      throw new Error("No documents to index");
    }
    
    // Create the vector index
    await progress.report("Creating vector index (this may take a while)...");
    
    try {
      const index = await VectorStoreIndex.fromDocuments(documents);
      
      // Persist the index
      await fs.mkdir(this.indexPath, { recursive: true });
      await index.storageContext.persist({ persistDir: this.indexPath });
      
      await progress.report(`Vector index saved to ${this.indexPath}`);
    } catch (error) {
      console.error("Failed to create vector index:", error);
      throw new Error("Failed to create vector index. Check your LlamaIndex configuration.");
    }
  }
  
  /**
   * Chunk a file into smaller pieces for embedding
   */
  private async chunkFile(content: string, file: FileNode): Promise<Chunk[]> {
    if (file.type === "code" || file.type === "test") {
      // Larger chunks for code files with overlap
      return this.chunkByLines(content, 100, 20);
    }
    
    if (file.type === "doc") {
      // Chunk by paragraphs for documentation
      return this.chunkByParagraph(content);
    }
    
    // Smaller chunks for config and other files
    return this.chunkByLines(content, 50, 10);
  }
  
  /**
   * Chunk content by lines with overlap
   */
  private chunkByLines(content: string, linesPerChunk: number, overlap: number): Chunk[] {
    const lines = content.split("\n");
    const chunks: Chunk[] = [];
    
    if (lines.length <= linesPerChunk) {
      // File is small enough to be one chunk
      return [{
        content: content,
        type: "section",
        startLine: 0,
        endLine: lines.length - 1,
      }];
    }
    
    for (let i = 0; i < lines.length; i += (linesPerChunk - overlap)) {
      const endIndex = Math.min(i + linesPerChunk, lines.length);
      const chunkLines = lines.slice(i, endIndex);
      
      chunks.push({
        content: chunkLines.join("\n"),
        type: "section",
        startLine: i,
        endLine: endIndex - 1,
      });
      
      // Stop if we've reached the end
      if (endIndex >= lines.length) break;
    }
    
    return chunks;
  }
  
  /**
   * Chunk content by paragraphs (for documentation)
   */
  private chunkByParagraph(content: string): Chunk[] {
    const paragraphs = content.split(/\n\n+/).filter(p => p.trim().length > 0);
    
    // Group small paragraphs together
    const chunks: Chunk[] = [];
    let currentChunk = "";
    const maxChunkSize = 1500; // Characters
    
    for (const para of paragraphs) {
      if (currentChunk.length + para.length > maxChunkSize && currentChunk.length > 0) {
        chunks.push({
          content: currentChunk.trim(),
          type: "paragraph",
          startLine: -1,
          endLine: -1,
        });
        currentChunk = para;
      } else {
        currentChunk += (currentChunk ? "\n\n" : "") + para;
      }
    }
    
    if (currentChunk.trim().length > 0) {
      chunks.push({
        content: currentChunk.trim(),
        type: "paragraph",
        startLine: -1,
        endLine: -1,
      });
    }
    
    return chunks;
  }
  
  /**
   * Search the vector index
   */
  async search(query: string, indexPath: string): Promise<SearchResult[]> {
    await loadLlamaIndex();
    
    try {
      // Load the persisted index
      const storageContext = await storageContextFromDefaults({
        persistDir: indexPath,
      });
      
      const index = await VectorStoreIndex.init({ storageContext });
      
      // Create a query engine
      const queryEngine = index.asQueryEngine({ similarityTopK: 10 });
      
      // Execute the query
      const response = await queryEngine.query({ query });
      
      // Extract and format results
      const results: SearchResult[] = [];
      
      if (response.sourceNodes) {
        for (const node of response.sourceNodes) {
          results.push({
            content: node.node?.text || node.text || "",
            filePath: node.node?.metadata?.filePath || node.metadata?.filePath || "",
            fileType: (node.node?.metadata?.fileType || node.metadata?.fileType || "other") as FileType,
            summary: node.node?.metadata?.summary || node.metadata?.summary || "",
            score: node.score || 0,
            startLine: node.node?.metadata?.startLine ?? node.metadata?.startLine,
            endLine: node.node?.metadata?.endLine ?? node.metadata?.endLine,
          });
        }
      }
      
      return results;
    } catch (error) {
      console.error("Search failed:", error);
      throw new Error("Failed to search the index. Make sure the codebase has been initialized.");
    }
  }
  
  /**
   * Check if an index exists for the given path
   */
  static async exists(rootPath: string): Promise<boolean> {
    const indexPath = path.join(rootPath, ".mcp_index");
    try {
      await fs.access(indexPath);
      return true;
    } catch {
      return false;
    }
  }
  
  /**
   * Get the default index path for a root path
   */
  static getIndexPath(rootPath: string): string {
    return path.join(rootPath, ".mcp_index");
  }
}
