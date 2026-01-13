import path from "node:path";
import fs from "node:fs/promises";

// Binary file extensions that should be skipped
const BINARY_EXTENSIONS: Set<string> = new Set([
  // Images
  ".png", ".jpg", ".jpeg", ".gif", ".bmp", ".ico", ".webp", ".svg", ".tiff", ".tif",
  ".psd", ".ai", ".eps", ".raw", ".cr2", ".nef", ".heic", ".heif",
  
  // Audio
  ".mp3", ".wav", ".flac", ".aac", ".ogg", ".wma", ".m4a", ".aiff",
  
  // Video
  ".mp4", ".avi", ".mov", ".wmv", ".flv", ".mkv", ".webm", ".m4v", ".mpeg", ".mpg",
  
  // Archives
  ".zip", ".tar", ".gz", ".bz2", ".xz", ".7z", ".rar", ".jar", ".war", ".ear",
  
  // Documents
  ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".odt", ".ods", ".odp",
  
  // Fonts
  ".ttf", ".otf", ".woff", ".woff2", ".eot",
  
  // Compiled/Binary
  ".exe", ".dll", ".so", ".dylib", ".a", ".o", ".obj", ".lib",
  ".class", ".pyc", ".pyo", ".pyd",
  ".wasm",
  ".node",
  
  // Database
  ".db", ".sqlite", ".sqlite3", ".mdb",
  
  // Other binary formats
  ".bin", ".dat", ".dmg", ".iso", ".img",
]);

// Default directories to exclude
const DEFAULT_EXCLUDES: string[] = [
  ".git",
  "node_modules",
  ".next",
  "dist",
  "build",
  "out",
  "coverage",
  ".vscode",
  ".idea",
  "__pycache__",
  ".pytest_cache",
  ".mypy_cache",
  ".tox",
  "venv",
  ".venv",
  "env",
  ".env",
  "target",  // Rust/Java
  "vendor",  // Go/PHP
  ".gradle",
  ".mvn",
  ".cargo",
  ".npm",
  ".yarn",
  ".pnpm-store",
  "tmp",
  "temp",
  ".cache",
  ".parcel-cache",
  ".turbo",
];

// File patterns to exclude
const EXCLUDE_PATTERNS: RegExp[] = [
  /\.log$/i,
  /\.lock$/i,
  /package-lock\.json$/i,
  /yarn\.lock$/i,
  /pnpm-lock\.yaml$/i,
  /composer\.lock$/i,
  /Gemfile\.lock$/i,
  /poetry\.lock$/i,
  /Cargo\.lock$/i,
  /\.map$/i,      // Source maps
  /\.min\.[jc]ss?$/i,  // Minified files
  /\.bundle\.[jt]sx?$/i,  // Bundled files
];

/**
 * Check if a path should be excluded by default
 */
export function shouldExcludeByDefault(relativePath: string): boolean {
  const parts = relativePath.split(path.sep);
  
  // Check if any path component is in the default excludes
  for (const part of parts) {
    if (DEFAULT_EXCLUDES.includes(part)) {
      return true;
    }
  }
  
  // Check file patterns
  for (const pattern of EXCLUDE_PATTERNS) {
    if (pattern.test(relativePath)) {
      return true;
    }
  }
  
  return false;
}

/**
 * Check if a file is likely binary based on extension
 */
export function isBinaryFile(filePath: string): boolean {
  const ext = path.extname(filePath).toLowerCase();
  return BINARY_EXTENSIONS.has(ext);
}

/**
 * Check if file content appears to be binary
 */
export async function isBinaryContent(filePath: string): Promise<boolean> {
  try {
    const fd = await fs.open(filePath, "r");
    const buffer = Buffer.alloc(512);
    const { bytesRead } = await fd.read(buffer, 0, 512, 0);
    await fd.close();
    
    if (bytesRead === 0) {
      return false; // Empty file is not binary
    }
    
    // Check for null bytes (common in binary files)
    for (let i = 0; i < bytesRead; i++) {
      if (buffer[i] === 0) {
        return true;
      }
    }
    
    return false;
  } catch {
    return true; // If we can't read it, treat as binary
  }
}

/**
 * Check if a file should be indexed
 */
export async function shouldIndexFile(
  absolutePath: string,
  relativePath: string,
  maxFileSize?: number
): Promise<{ shouldIndex: boolean; reason?: string }> {
  // Check default exclusions
  if (shouldExcludeByDefault(relativePath)) {
    return { shouldIndex: false, reason: "default exclusion" };
  }
  
  // Check binary extension
  if (isBinaryFile(absolutePath)) {
    return { shouldIndex: false, reason: "binary extension" };
  }
  
  try {
    const stats = await fs.stat(absolutePath);
    
    // Check if it's a file
    if (!stats.isFile()) {
      return { shouldIndex: false, reason: "not a file" };
    }
    
    // Check file size
    if (maxFileSize && stats.size > maxFileSize) {
      return { shouldIndex: false, reason: "file too large" };
    }
    
    // Check for binary content
    if (await isBinaryContent(absolutePath)) {
      return { shouldIndex: false, reason: "binary content" };
    }
    
    return { shouldIndex: true };
  } catch {
    return { shouldIndex: false, reason: "cannot read file" };
  }
}
