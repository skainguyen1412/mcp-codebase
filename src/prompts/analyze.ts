import { FileType } from "../types/manifest.js";

/**
 * Universal file analysis prompt that extracts summary, imports, exports, and file type
 */
export function getAnalysisPrompt(filePath: string, content: string): string {
  // Truncate very large files to avoid context limits
  const maxChars = 30000;
  const truncatedContent = content.length > maxChars 
    ? content.substring(0, maxChars) + "\n\n... [truncated]"
    : content;
  
  return `You are analyzing a code file to create a codebase index.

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
\`\`\`
${truncatedContent}
\`\`\``;
}

/**
 * Parse the LLM response into structured data
 */
export function parseAnalysisResponse(
  text: string, 
  filePath: string,
  fallbackType: FileType
): {
  summary: string;
  imports: string[];
  exports: string[];
  type: FileType;
} {
  const summaryMatch = text.match(/Summary:\s*(.+)/i);
  const importsMatch = text.match(/Imports:\s*(.+)/i);
  const exportsMatch = text.match(/Exports:\s*(.+)/i);
  const typeMatch = text.match(/Type:\s*(\w+)/i);
  
  // Parse imports
  const importsStr = importsMatch?.[1]?.trim() || "none";
  const imports = importsStr.toLowerCase() === "none" || importsStr === ""
    ? []
    : importsStr
        .replace(/[\[\]]/g, "") // Remove brackets if present
        .split(",")
        .map(i => i.trim())
        .filter(i => i && i.startsWith("./") || i.startsWith("../"));
  
  // Parse exports
  const exportsStr = exportsMatch?.[1]?.trim() || "none";
  const exports = exportsStr.toLowerCase() === "none" || exportsStr === ""
    ? []
    : exportsStr
        .replace(/[\[\]]/g, "")
        .split(",")
        .map(e => e.trim())
        .filter(Boolean);
  
  // Parse type
  const typeStr = typeMatch?.[1]?.toLowerCase() || "";
  const validTypes: FileType[] = ["code", "test", "config", "doc", "build", "style", "markup", "script", "data", "other"];
  const type: FileType = validTypes.includes(typeStr as FileType) 
    ? (typeStr as FileType) 
    : fallbackType;
  
  return {
    summary: summaryMatch?.[1]?.trim() || "No summary available",
    imports,
    exports,
    type,
  };
}
