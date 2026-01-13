import path from "node:path";
import fs from "node:fs/promises";
import { VectorIndexBuilder } from "../core/vectorIndex.js";
import { SearchResult } from "../types/manifest.js";
import { progress } from "../utils/progress.js";

/**
 * Search a codebase using semantic search
 */
export async function searchCodebase(
  rootPath: string,
  query: string
): Promise<string> {
  progress.reset();
  
  const resolvedPath = path.resolve(rootPath);
  
  // Check if index exists
  const indexPath = VectorIndexBuilder.getIndexPath(resolvedPath);
  
  try {
    await fs.access(indexPath);
  } catch {
    throw new Error(
      `Vector index not found at ${indexPath}. Please run init_codebase first.`
    );
  }
  
  await progress.report(`Searching for: "${query}"`);
  
  // Perform the search
  const vectorBuilder = new VectorIndexBuilder();
  const results = await vectorBuilder.search(query, indexPath);
  
  await progress.reportComplete(`Found ${results.length} results`);
  
  // Format results
  return formatSearchResults(results, query);
}

/**
 * Format search results as a readable string
 */
function formatSearchResults(results: SearchResult[], query: string): string {
  if (results.length === 0) {
    return `No results found for: "${query}"\n\nTry rephrasing your query or using different keywords.`;
  }
  
  let output = `Found ${results.length} relevant sections for: "${query}"\n\n`;
  
  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    
    output += `### ${i + 1}. ${result.filePath}\n`;
    output += `**Type**: ${result.fileType} | **Score**: ${result.score.toFixed(3)}\n`;
    
    if (result.summary) {
      output += `**Context**: ${result.summary}\n`;
    }
    
    if (result.startLine !== undefined && result.startLine >= 0) {
      output += `**Lines**: ${result.startLine + 1}-${result.endLine! + 1}\n`;
    }
    
    output += "\n```\n";
    
    // Truncate very long content
    const maxContentLength = 500;
    const content = result.content.length > maxContentLength
      ? result.content.substring(0, maxContentLength) + "\n... [truncated]"
      : result.content;
    
    output += content;
    output += "\n```\n\n";
  }
  
  return output;
}
