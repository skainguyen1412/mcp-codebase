import path from "node:path";
import fs from "node:fs/promises";
import { CodebaseCrawler } from "../core/crawler.js";
import { FileAnalyzer, LLMClient } from "../core/analyzer.js";
import { ManifestBuilder } from "../core/manifest.js";
import { VectorIndexBuilder } from "../core/vectorIndex.js";
import { progress } from "../utils/progress.js";
import { RepoManifest } from "../types/manifest.js";

/**
 * Initialize a codebase for mentoring
 * This is the main entry point for indexing a repository
 */
export async function initCodebase(
  rootPath: string,
  llmClient: LLMClient
): Promise<string> {
  progress.reset();
  
  // Validate path exists
  const resolvedPath = path.resolve(rootPath);
  
  try {
    const stats = await fs.stat(resolvedPath);
    if (!stats.isDirectory()) {
      throw new Error(`Path is not a directory: ${resolvedPath}`);
    }
  } catch (error) {
    throw new Error(`Path does not exist or is not accessible: ${resolvedPath}`);
  }
  
  // Phase 1: Crawl the directory
  await progress.reportPhase(1, 4, "Crawling directory...");
  
  const crawler = new CodebaseCrawler();
  const crawlerResult = await crawler.crawl({
    rootPath: resolvedPath,
    respectGitignore: true,
  });
  
  await progress.report(`Found ${crawlerResult.files.length} files to analyze`);
  
  if (crawlerResult.files.length === 0) {
    throw new Error("No files found to index. Check the path and .gitignore settings.");
  }
  
  // Phase 2: Analyze files with AI
  await progress.reportPhase(2, 4, "Analyzing files with AI...");
  
  const analyzer = new FileAnalyzer(llmClient);
  const analysisResults = await analyzer.analyzeAll(
    crawlerResult.files,
    resolvedPath,
    3 // Concurrency limit
  );
  
  await progress.report(`Analyzed ${analysisResults.size} files`);
  
  // Phase 3: Build manifest
  await progress.reportPhase(3, 4, "Building manifest...");
  
  const builder = new ManifestBuilder(resolvedPath);
  const manifest = await builder.build(crawlerResult, analysisResults);
  
  const manifestPath = ManifestBuilder.getManifestPath(resolvedPath);
  await builder.save(manifest, manifestPath);
  
  // Phase 4: Create vector index
  await progress.reportPhase(4, 4, "Creating vector index...");
  
  try {
    const vectorBuilder = new VectorIndexBuilder();
    await vectorBuilder.build(manifest, resolvedPath);
  } catch (error) {
    // Vector index is optional - continue if it fails
    console.error("Warning: Failed to create vector index:", error);
    await progress.report("Warning: Vector index creation failed (search may not work)");
  }
  
  // Return summary
  return formatCompletionSummary(manifest);
}

/**
 * Format the completion summary message
 */
function formatCompletionSummary(manifest: RepoManifest): string {
  const languageStats = Object.entries(manifest.stats.byLanguage)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([lang, count]) => `${lang} (${count})`)
    .join(", ");
  
  const typeStats = Object.entries(manifest.stats.byType)
    .filter(([_, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([type, count]) => `${type} (${count})`)
    .join(", ");
  
  return `
Initialization Complete!

Summary:
- Project: ${manifest.projectName}
- Total Files: ${manifest.stats.totalFiles}
- Total Size: ${(manifest.stats.totalSize / 1024).toFixed(1)} KB
- Languages: ${languageStats}
- File Types: ${typeStats}
- Dependencies: ${manifest.dependencyGraph.edges.length} relationships mapped
- Entry Points: ${manifest.stats.entryPoints.length > 0 ? manifest.stats.entryPoints.join(", ") : "None detected"}
${manifest.git ? `- Git Branch: ${manifest.git.branch} (${manifest.git.commit.slice(0, 7)})` : ""}

Files created:
- Manifest: ${manifest.rootPath}/.mcp_manifest.json
- Vector Index: ${manifest.rootPath}/.mcp_index/

Ready to use generate_tutorial and search_codebase!
`.trim();
}
