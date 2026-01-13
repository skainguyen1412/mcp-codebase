import path from "node:path";
import { FileType } from "../types/manifest.js";

// Language mapping by extension
const LANGUAGE_MAP: Record<string, string> = {
  // JavaScript/TypeScript
  ".ts": "TypeScript",
  ".tsx": "TypeScript",
  ".js": "JavaScript",
  ".jsx": "JavaScript",
  ".mjs": "JavaScript",
  ".cjs": "JavaScript",
  
  // Python
  ".py": "Python",
  ".pyw": "Python",
  ".pyi": "Python",
  
  // Java/JVM
  ".java": "Java",
  ".kt": "Kotlin",
  ".kts": "Kotlin",
  ".scala": "Scala",
  ".groovy": "Groovy",
  
  // C/C++
  ".c": "C",
  ".h": "C",
  ".cpp": "C++",
  ".hpp": "C++",
  ".cc": "C++",
  ".cxx": "C++",
  
  // C#/F#
  ".cs": "C#",
  ".fs": "F#",
  ".fsx": "F#",
  
  // Go
  ".go": "Go",
  
  // Rust
  ".rs": "Rust",
  
  // Ruby
  ".rb": "Ruby",
  ".erb": "Ruby",
  
  // PHP
  ".php": "PHP",
  
  // Swift/Objective-C
  ".swift": "Swift",
  ".m": "Objective-C",
  ".mm": "Objective-C++",
  
  // Shell
  ".sh": "Shell",
  ".bash": "Bash",
  ".zsh": "Zsh",
  ".fish": "Fish",
  
  // Web
  ".html": "HTML",
  ".htm": "HTML",
  ".css": "CSS",
  ".scss": "SCSS",
  ".sass": "Sass",
  ".less": "Less",
  
  // Data/Config
  ".json": "JSON",
  ".yaml": "YAML",
  ".yml": "YAML",
  ".toml": "TOML",
  ".xml": "XML",
  ".ini": "INI",
  
  // Documentation
  ".md": "Markdown",
  ".mdx": "MDX",
  ".txt": "Text",
  ".rst": "reStructuredText",
  
  // Other languages
  ".lua": "Lua",
  ".r": "R",
  ".R": "R",
  ".pl": "Perl",
  ".pm": "Perl",
  ".ex": "Elixir",
  ".exs": "Elixir",
  ".erl": "Erlang",
  ".hrl": "Erlang",
  ".hs": "Haskell",
  ".lhs": "Haskell",
  ".clj": "Clojure",
  ".cljs": "ClojureScript",
  ".dart": "Dart",
  ".vue": "Vue",
  ".svelte": "Svelte",
  ".sql": "SQL",
  ".graphql": "GraphQL",
  ".gql": "GraphQL",
  ".proto": "Protocol Buffers",
  ".dockerfile": "Dockerfile",
};

// Config files that should be classified as config regardless of extension
const CONFIG_FILES: Set<string> = new Set([
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "jsconfig.json",
  "webpack.config.js",
  "webpack.config.ts",
  "rollup.config.js",
  "rollup.config.ts",
  "vite.config.js",
  "vite.config.ts",
  "next.config.js",
  "next.config.ts",
  "nuxt.config.js",
  "nuxt.config.ts",
  "babel.config.js",
  "babel.config.json",
  ".babelrc",
  ".eslintrc",
  ".eslintrc.js",
  ".eslintrc.json",
  ".eslintrc.yml",
  ".prettierrc",
  ".prettierrc.js",
  ".prettierrc.json",
  "Cargo.toml",
  "Cargo.lock",
  "go.mod",
  "go.sum",
  "requirements.txt",
  "Pipfile",
  "Pipfile.lock",
  "pyproject.toml",
  "setup.py",
  "setup.cfg",
  "Gemfile",
  "Gemfile.lock",
  "pom.xml",
  "build.gradle",
  "build.gradle.kts",
  "settings.gradle",
  "settings.gradle.kts",
  ".env",
  ".env.local",
  ".env.example",
  ".env.development",
  ".env.production",
  ".gitignore",
  ".gitattributes",
  ".editorconfig",
  ".npmrc",
  ".nvmrc",
  ".dockerignore",
  "docker-compose.yml",
  "docker-compose.yaml",
  "Dockerfile",
  "Makefile",
  "CMakeLists.txt",
  "jest.config.js",
  "jest.config.ts",
  "vitest.config.js",
  "vitest.config.ts",
  "playwright.config.ts",
  "cypress.config.js",
  "cypress.config.ts",
  ".github",
  ".gitlab-ci.yml",
  ".travis.yml",
  "netlify.toml",
  "vercel.json",
  "fly.toml",
]);

/**
 * Detect the programming language of a file based on its extension
 */
export function detectLanguage(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const basename = path.basename(filePath).toLowerCase();
  
  // Check for special filenames
  if (basename === "dockerfile" || basename.startsWith("dockerfile.")) {
    return "Dockerfile";
  }
  if (basename === "makefile") {
    return "Makefile";
  }
  if (basename === "cmakelists.txt") {
    return "CMake";
  }
  
  return LANGUAGE_MAP[ext] || "Unknown";
}

/**
 * Detect the file type category
 */
export function detectFileType(filePath: string): FileType {
  const basename = path.basename(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const lowerPath = filePath.toLowerCase();
  
  // Test files (highest priority)
  if (
    basename.includes(".test.") ||
    basename.includes(".spec.") ||
    basename.includes("_test.") ||
    basename.includes("-test.") ||
    lowerPath.includes("/__tests__/") ||
    lowerPath.includes("/tests/") ||
    lowerPath.includes("/test/") ||
    lowerPath.includes("\\__tests__\\") ||
    lowerPath.includes("\\tests\\") ||
    lowerPath.includes("\\test\\")
  ) {
    return "test";
  }
  
  // Config files by name
  if (CONFIG_FILES.has(basename)) {
    return "config";
  }
  
  // Documentation files
  if ([".md", ".mdx", ".txt", ".rst", ".adoc"].includes(ext)) {
    return "doc";
  }
  if (basename.toLowerCase() === "readme" || basename.toLowerCase().startsWith("readme.")) {
    return "doc";
  }
  if (basename.toLowerCase() === "changelog" || basename.toLowerCase().startsWith("changelog.")) {
    return "doc";
  }
  if (basename.toLowerCase() === "license" || basename.toLowerCase().startsWith("license.")) {
    return "doc";
  }
  
  // Style files
  if ([".css", ".scss", ".sass", ".less", ".styl"].includes(ext)) {
    return "style";
  }
  
  // Markup files
  if ([".html", ".htm", ".jsx", ".tsx", ".vue", ".svelte"].includes(ext)) {
    return "markup";
  }
  
  // Script files
  if ([".sh", ".bash", ".zsh", ".fish", ".ps1", ".psm1", ".bat", ".cmd"].includes(ext)) {
    return "script";
  }
  
  // Build files
  if (
    basename.toLowerCase() === "dockerfile" ||
    basename.toLowerCase().startsWith("dockerfile.") ||
    basename.toLowerCase() === "makefile" ||
    basename.toLowerCase() === "cmakelists.txt" ||
    [".yml", ".yaml"].includes(ext) && (
      lowerPath.includes(".github/") ||
      lowerPath.includes(".gitlab-ci") ||
      lowerPath.includes("docker-compose")
    )
  ) {
    return "build";
  }
  
  // Data/Config files by extension
  if ([".json", ".yaml", ".yml", ".toml", ".ini", ".cfg", ".conf"].includes(ext)) {
    // Check if it's in a config-like path
    if (lowerPath.includes("/config/") || lowerPath.includes("\\config\\")) {
      return "config";
    }
    return "data";
  }
  
  // Code files (default for known languages)
  const language = detectLanguage(filePath);
  if (language !== "Unknown") {
    return "code";
  }
  
  return "other";
}

/**
 * Check if a file is likely an entry point
 */
export function isEntryPoint(filePath: string): boolean {
  const basename = path.basename(filePath).toLowerCase();
  const entryNames = [
    "index.ts", "index.js", "index.tsx", "index.jsx",
    "main.ts", "main.js", "main.tsx", "main.jsx",
    "app.ts", "app.js", "app.tsx", "app.jsx",
    "server.ts", "server.js",
    "cli.ts", "cli.js",
    "mod.ts", // Deno
    "__init__.py",
    "main.py", "app.py", "run.py",
    "main.go",
    "main.rs", "lib.rs",
    "main.java", "application.java",
    "main.kt", "app.kt",
  ];
  
  return entryNames.includes(basename);
}
