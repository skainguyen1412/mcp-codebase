import path from "node:path";
import fs from "node:fs/promises";
import { ManifestBuilder } from "../core/manifest.js";
import { buildCurriculumPrompt, buildProjectMap } from "../prompts/curriculum.js";
import { LLMClient } from "../core/analyzer.js";
import { progress } from "../utils/progress.js";

/**
 * Generate a tutorial/learning guide for a codebase
 */
export async function generateTutorial(
  rootPath: string,
  llmClient: LLMClient,
  focusTopic?: string
): Promise<string> {
  progress.reset();
  
  const resolvedPath = path.resolve(rootPath);
  
  // Check if manifest exists
  const manifestPath = ManifestBuilder.getManifestPath(resolvedPath);
  
  try {
    await fs.access(manifestPath);
  } catch {
    throw new Error(
      `Manifest not found at ${manifestPath}. Please run init_codebase first.`
    );
  }
  
  await progress.report("Loading manifest...");
  
  // Load the manifest
  const builder = new ManifestBuilder(resolvedPath);
  const manifest = await builder.load(manifestPath);
  
  await progress.report(`Loaded manifest with ${manifest.files.length} files`);
  
  // Build the project map
  const projectMap = buildProjectMap(manifest, focusTopic);
  
  if (projectMap.length === 0) {
    if (focusTopic) {
      throw new Error(`No files found matching focus topic: "${focusTopic}"`);
    }
    throw new Error("No files in manifest to generate tutorial from");
  }
  
  await progress.report("Generating tutorial...");
  
  // Build the curriculum prompt
  const prompt = buildCurriculumPrompt(manifest, projectMap, focusTopic);
  
  // Call the LLM to generate the tutorial
  const tutorial = await llmClient.complete(prompt);
  
  await progress.reportComplete("Tutorial generated");
  
  return tutorial;
}
