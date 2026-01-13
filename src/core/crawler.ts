import path from "node:path";
import fs from "node:fs/promises";
import fg from "fast-glob";
import ignoreLib from "ignore";
import type { Ignore } from "ignore";
import { CrawlerOptions, CrawlerResult } from "../types/manifest.js";
import { shouldExcludeByDefault, isBinaryFile, isBinaryContent } from "../utils/fileFilter.js";
import { progress } from "../utils/progress.js";

/**
 * File system crawler that respects .gitignore and smart filtering
 */
export class CodebaseCrawler {
  private ig: Ignore | null = null;
  private rootPath: string = "";
  
  /**
   * Crawl a directory and return all indexable files
   */
  async crawl(options: CrawlerOptions): Promise<CrawlerResult> {
    this.rootPath = path.resolve(options.rootPath);
    
    // Verify the path exists
    try {
      const stats = await fs.stat(this.rootPath);
      if (!stats.isDirectory()) {
        throw new Error(`Path is not a directory: ${this.rootPath}`);
      }
    } catch (error) {
      throw new Error(`Cannot access path: ${this.rootPath}`);
    }
    
    // Load .gitignore if requested
    if (options.respectGitignore) {
      await this.loadGitignore();
    }
    
    await progress.report("Scanning directory structure...");
    
    // Use fast-glob to find all files
    const allFiles = await fg("**/*", {
      cwd: this.rootPath,
      absolute: true,
      dot: true,
      onlyFiles: true,
      followSymbolicLinks: false,
      ignore: [
        "**/node_modules/**",
        "**/.git/**",
        "**/dist/**",
        "**/build/**",
        "**/.next/**",
        "**/coverage/**",
        "**/__pycache__/**",
        "**/venv/**",
        "**/.venv/**",
        "**/target/**",
        "**/vendor/**",
      ],
    });
    
    await progress.report(`Found ${allFiles.length} files, filtering...`);
    
    const files: string[] = [];
    const skipped: string[] = [];
    let totalSize = 0;
    
    for (let i = 0; i < allFiles.length; i++) {
      const absolutePath = allFiles[i];
      const relativePath = path.relative(this.rootPath, absolutePath);
      
      // Report progress every 100 files
      if (i % 100 === 0) {
        await progress.reportProgress("Filtering files", i, allFiles.length);
      }
      
      // Check gitignore
      if (this.ig && this.ig.ignores(relativePath)) {
        skipped.push(relativePath);
        continue;
      }
      
      // Check default exclusions
      if (shouldExcludeByDefault(relativePath)) {
        skipped.push(relativePath);
        continue;
      }
      
      // Check binary extension
      if (isBinaryFile(absolutePath)) {
        skipped.push(relativePath);
        continue;
      }
      
      // Get file stats
      try {
        const stats = await fs.stat(absolutePath);
        
        // Skip if too large (optional)
        if (options.maxFileSize && stats.size > options.maxFileSize) {
          skipped.push(relativePath);
          continue;
        }
        
        // Check binary content
        if (await isBinaryContent(absolutePath)) {
          skipped.push(relativePath);
          continue;
        }
        
        files.push(absolutePath);
        totalSize += stats.size;
      } catch {
        skipped.push(relativePath);
      }
    }
    
    await progress.report(`Filtered to ${files.length} indexable files (${skipped.length} skipped)`);
    
    return {
      files,
      totalSize,
      skipped,
    };
  }
  
  /**
   * Load and parse .gitignore file
   */
  private async loadGitignore(): Promise<void> {
    const gitignorePath = path.join(this.rootPath, ".gitignore");
    
    try {
      const content = await fs.readFile(gitignorePath, "utf-8");
      this.ig = ignoreLib.default().add(content);
    } catch {
      // No .gitignore file, that's fine
      this.ig = null;
    }
  }
}
