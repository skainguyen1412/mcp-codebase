// MCP Tool input interfaces

export interface InitCodebaseInput {
  rootPath: string;
}

export interface GenerateTutorialInput {
  rootPath: string;
  focusTopic?: string;
}

export interface SearchCodebaseInput {
  rootPath: string;
  query: string;
}

// MCP Tool output interfaces

export interface ToolResult {
  success: boolean;
  message: string;
  data?: unknown;
}

// Progress callback type
export type ProgressCallback = (message: string) => Promise<void>;
