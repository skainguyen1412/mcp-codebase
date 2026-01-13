import { RepoManifest, DependencyGraph } from "../types/manifest.js";

/**
 * Build the curriculum prompt for tutorial generation
 */
export function buildCurriculumPrompt(
  manifest: RepoManifest,
  projectMap: string,
  focusTopic?: string
): string {
  return `You are a senior software engineer creating an onboarding tutorial for a codebase.

PROJECT INFO:
- Name: ${manifest.projectName}
- Total Files: ${manifest.stats.totalFiles}
- Languages: ${Object.keys(manifest.stats.byLanguage).join(", ")}
${manifest.git ? `- Git Branch: ${manifest.git.branch} (${manifest.git.commit.slice(0, 7)})` : ""}

PROJECT MAP (file summaries):
${projectMap}

DEPENDENCY GRAPH:
${formatDependencyGraph(manifest.dependencyGraph)}

${focusTopic ? `FOCUS: Create a tutorial specifically about "${focusTopic}"` : ""}

Create a comprehensive "Zero to Hero" tutorial with the following structure:

# ${manifest.projectName} - Learning Guide

## Overview
[1-2 paragraphs explaining what this project does, based on the files and their summaries]

## Architecture
[Mermaid.js diagram showing key files and their relationships]
\`\`\`mermaid
graph TD
    [Use the dependency graph to show connections]
\`\`\`

## Learning Path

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

## Key Insights
[Important patterns, architectural decisions, etc. based on the codebase structure]

IMPORTANT RULES:
1. DO NOT hallucinate code - use ONLY the summaries provided
2. Base your explanations on the actual file summaries and dependency graph
3. For each file mentioned, explain WHY it exists and how it fits into the bigger picture
4. Include specific file paths in your explanations
5. Make the Mermaid diagram readable (max 15-20 nodes, show only key relationships)
6. Highlight entry points, config files, and test coverage

Generate the tutorial now:`;
}

/**
 * Format the dependency graph for the prompt
 */
function formatDependencyGraph(graph: DependencyGraph): string {
  // Show sample of key dependencies
  const importEdges = graph.edges.filter(e => e.type === "import");
  const sample = importEdges.slice(0, 30);
  
  if (sample.length === 0) {
    return "No dependencies mapped";
  }
  
  return sample.map(e => `${e.from} → ${e.to}`).join("\n");
}

/**
 * Build a compact project map from the manifest
 */
export function buildProjectMap(manifest: RepoManifest, focusTopic?: string): string {
  let files = manifest.files;
  
  // Filter by focus topic if provided
  if (focusTopic) {
    const lowerTopic = focusTopic.toLowerCase();
    files = files.filter(f =>
      f.summary.toLowerCase().includes(lowerTopic) ||
      f.relativePath.toLowerCase().includes(lowerTopic)
    );
  }
  
  // Sort by file type for better organization
  const typeOrder: Record<string, number> = {
    config: 0,
    doc: 1,
    code: 2,
    markup: 3,
    style: 4,
    test: 5,
    build: 6,
    script: 7,
    data: 8,
    other: 9,
  };
  
  files.sort((a, b) => (typeOrder[a.type] || 9) - (typeOrder[b.type] || 9));
  
  // Format as compact list
  return files
    .map(f => `- ${f.relativePath} (${f.language}, ${f.type}): ${f.summary}`)
    .join("\n");
}
