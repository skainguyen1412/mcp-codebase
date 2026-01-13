import path from "node:path";
import fs from "node:fs/promises";
import {
  RepoManifest,
  FileNode,
  DependencyGraph,
  DependencyEdge,
  CrawlerResult,
  AnalysisResult,
  FileType,
  RepoStats,
} from "../types/manifest.js";
import { detectLanguage, detectFileType, isEntryPoint } from "../utils/languageDetect.js";
import { getGitInfo } from "../utils/git.js";
import { resolveImport } from "./analyzer.js";
import { progress } from "../utils/progress.js";

const MANIFEST_VERSION = "1.0.0";

/**
 * Build and manage the repository manifest
 */
export class ManifestBuilder {
  private files: FileNode[] = [];
  private rootPath: string;
  
  constructor(rootPath: string) {
    this.rootPath = path.resolve(rootPath);
  }
  
  /**
   * Build the complete manifest from crawler and analysis results
   */
  async build(
    crawlerResult: CrawlerResult,
    analysisResults: Map<string, AnalysisResult>
  ): Promise<RepoManifest> {
    await progress.report("Building manifest...");
    
    const existingFiles = new Set(crawlerResult.files);
    
    // 1. Create FileNodes
    for (const filePath of crawlerResult.files) {
      const analysis = analysisResults.get(filePath);
      
      if (!analysis) {
        console.warn(`No analysis result for ${filePath}`);
        continue;
      }
      
      const relativePath = path.relative(this.rootPath, filePath);
      const stats = await fs.stat(filePath);
      const content = await fs.readFile(filePath, "utf-8");
      const linesOfCode = content.split("\n").length;
      
      // Resolve imports to actual file paths
      const resolvedImports: string[] = [];
      for (const imp of analysis.imports) {
        const resolved = resolveImport(imp, filePath, this.rootPath, existingFiles);
        if (resolved) {
          resolvedImports.push(path.relative(this.rootPath, resolved));
        }
      }
      
      const fileNode: FileNode = {
        path: filePath,
        relativePath,
        summary: analysis.summary,
        imports: resolvedImports,
        exports: analysis.exports,
        language: detectLanguage(filePath),
        type: analysis.type,
        size: stats.size,
        linesOfCode,
        metadata: {
          isEntryPoint: isEntryPoint(filePath),
        },
      };
      
      this.files.push(fileNode);
    }
    
    // 2. Build test file relationships
    await this.linkTestFiles();
    
    // 3. Build dependency graph
    const dependencyGraph = this.buildDependencyGraph();
    
    // 4. Calculate stats
    const stats = this.calculateStats();
    
    // 5. Get git info
    const git = await getGitInfo(this.rootPath);
    
    // 6. Detect project name
    const projectName = await this.detectProjectName();
    
    // 7. Assemble manifest
    const manifest: RepoManifest = {
      version: MANIFEST_VERSION,
      projectName,
      rootPath: this.rootPath,
      generatedAt: new Date().toISOString(),
      files: this.files,
      dependencyGraph,
      stats,
      git,
    };
    
    await progress.report(`Manifest built: ${this.files.length} files indexed`);
    
    return manifest;
  }
  
  /**
   * Link test files to their corresponding source files
   */
  private async linkTestFiles(): Promise<void> {
    const testFiles = this.files.filter(f => f.type === "test");
    const sourceFiles = this.files.filter(f => f.type === "code" || f.type === "markup");
    
    for (const testFile of testFiles) {
      // Try to find the source file this test corresponds to
      const testBasename = path.basename(testFile.relativePath)
        .replace(/\.test\./i, ".")
        .replace(/\.spec\./i, ".")
        .replace(/_test\./i, ".")
        .replace(/-test\./i, ".");
      
      const testedFile = sourceFiles.find(sf => {
        const sourceBasename = path.basename(sf.relativePath);
        return sourceBasename === testBasename;
      });
      
      if (testedFile) {
        testFile.metadata.testedBy = [testedFile.relativePath];
        testedFile.metadata.hasTests = true;
        if (!testedFile.metadata.testedBy) {
          testedFile.metadata.testedBy = [];
        }
        testedFile.metadata.testedBy.push(testFile.relativePath);
      }
    }
  }
  
  /**
   * Build the dependency graph from file imports
   */
  private buildDependencyGraph(): DependencyGraph {
    const nodes = this.files.map(f => f.relativePath);
    const edges: DependencyEdge[] = [];
    
    for (const file of this.files) {
      // Add import edges
      for (const imp of file.imports) {
        edges.push({
          from: file.relativePath,
          to: imp,
          type: "import",
        });
      }
      
      // Add test edges
      if (file.type === "test" && file.metadata.testedBy) {
        for (const testedFile of file.metadata.testedBy) {
          edges.push({
            from: file.relativePath,
            to: testedFile,
            type: "test",
          });
        }
      }
    }
    
    return { nodes, edges };
  }
  
  /**
   * Calculate repository statistics
   */
  private calculateStats(): RepoStats {
    const byLanguage: Record<string, number> = {};
    const byType: Record<FileType, number> = {
      code: 0,
      test: 0,
      config: 0,
      doc: 0,
      build: 0,
      style: 0,
      markup: 0,
      script: 0,
      data: 0,
      other: 0,
    };
    
    let totalSize = 0;
    const entryPoints: string[] = [];
    
    for (const file of this.files) {
      // Count by language
      byLanguage[file.language] = (byLanguage[file.language] || 0) + 1;
      
      // Count by type
      byType[file.type] = (byType[file.type] || 0) + 1;
      
      // Sum total size
      totalSize += file.size;
      
      // Collect entry points
      if (file.metadata.isEntryPoint) {
        entryPoints.push(file.relativePath);
      }
    }
    
    return {
      totalFiles: this.files.length,
      totalSize,
      byLanguage,
      byType,
      entryPoints,
    };
  }
  
  /**
   * Detect project name from package.json or folder name
   */
  private async detectProjectName(): Promise<string> {
    // Try package.json
    try {
      const packagePath = path.join(this.rootPath, "package.json");
      const content = await fs.readFile(packagePath, "utf-8");
      const pkg = JSON.parse(content);
      if (pkg.name) {
        return pkg.name;
      }
    } catch {
      // No package.json
    }
    
    // Try Cargo.toml
    try {
      const cargoPath = path.join(this.rootPath, "Cargo.toml");
      const content = await fs.readFile(cargoPath, "utf-8");
      const nameMatch = content.match(/name\s*=\s*"([^"]+)"/);
      if (nameMatch) {
        return nameMatch[1];
      }
    } catch {
      // No Cargo.toml
    }
    
    // Try pyproject.toml
    try {
      const pyprojectPath = path.join(this.rootPath, "pyproject.toml");
      const content = await fs.readFile(pyprojectPath, "utf-8");
      const nameMatch = content.match(/name\s*=\s*"([^"]+)"/);
      if (nameMatch) {
        return nameMatch[1];
      }
    } catch {
      // No pyproject.toml
    }
    
    // Fall back to folder name
    return path.basename(this.rootPath);
  }
  
  /**
   * Save manifest to a JSON file
   */
  async save(manifest: RepoManifest, outputPath: string): Promise<void> {
    const json = JSON.stringify(manifest, null, 2);
    await fs.writeFile(outputPath, json, "utf-8");
    await progress.report(`Manifest saved to ${outputPath}`);
  }
  
  /**
   * Load manifest from a JSON file
   */
  async load(manifestPath: string): Promise<RepoManifest> {
    const content = await fs.readFile(manifestPath, "utf-8");
    return JSON.parse(content) as RepoManifest;
  }
  
  /**
   * Check if a manifest exists for the given root path
   */
  static async exists(rootPath: string): Promise<boolean> {
    const manifestPath = path.join(rootPath, ".mcp_manifest.json");
    try {
      await fs.access(manifestPath);
      return true;
    } catch {
      return false;
    }
  }
  
  /**
   * Get the default manifest path for a root path
   */
  static getManifestPath(rootPath: string): string {
    return path.join(rootPath, ".mcp_manifest.json");
  }
}
