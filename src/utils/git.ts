import { simpleGit, SimpleGit } from "simple-git";
import { GitInfo } from "../types/manifest.js";

/**
 * Extract git metadata from a repository
 */
export async function getGitInfo(rootPath: string): Promise<GitInfo | undefined> {
  try {
    const git: SimpleGit = simpleGit(rootPath);
    
    // Check if this is a git repository
    const isRepo = await git.checkIsRepo();
    if (!isRepo) {
      return undefined;
    }
    
    // Get current branch
    const branchResult = await git.branchLocal();
    const branch = branchResult.current;
    
    // Get latest commit
    const log = await git.log({ maxCount: 1 });
    const commit = log.latest?.hash || "";
    
    // Get remote URL
    const remotes = await git.getRemotes(true);
    const origin = remotes.find(r => r.name === "origin");
    const remote = origin?.refs.fetch;
    
    return {
      branch,
      commit,
      remote,
    };
  } catch (error) {
    // Not a git repo or git not available
    console.error("Failed to get git info:", error);
    return undefined;
  }
}

/**
 * Get list of files tracked by git (respects .gitignore)
 */
export async function getGitTrackedFiles(rootPath: string): Promise<string[] | null> {
  try {
    const git: SimpleGit = simpleGit(rootPath);
    
    // Check if this is a git repository
    const isRepo = await git.checkIsRepo();
    if (!isRepo) {
      return null;
    }
    
    // Get all tracked files
    const result = await git.raw(["ls-files"]);
    const files = result.split("\n").filter(f => f.trim().length > 0);
    
    return files;
  } catch {
    return null;
  }
}
