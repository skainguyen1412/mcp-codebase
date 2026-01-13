#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ErrorCode,
  McpError,
} from "@modelcontextprotocol/sdk/types.js";

import { initCodebase } from "./tools/init.js";
import { generateTutorial } from "./tools/tutorial.js";
import { searchCodebase } from "./tools/search.js";
import { LLMClient } from "./core/analyzer.js";
import { progress } from "./utils/progress.js";

/**
 * MCP-based LLM client that uses the sampling capability
 */
class MCPLLMClient implements LLMClient {
  constructor(private server: Server) {}

  async complete(prompt: string): Promise<string> {
    try {
      // Use MCP sampling to get completion from the host LLM
      const response = await this.server.request(
        {
          method: "sampling/createMessage",
          params: {
            messages: [
              {
                role: "user",
                content: {
                  type: "text",
                  text: prompt,
                },
              },
            ],
            maxTokens: 2000,
          },
        },
        { method: "sampling/createMessage" } as any
      );

      // Extract text from response
      if (response && typeof response === "object" && "content" in response) {
        const content = (response as any).content;
        if (content && typeof content === "object" && "text" in content) {
          return content.text;
        }
        if (typeof content === "string") {
          return content;
        }
      }

      throw new Error("Invalid response from sampling");
    } catch (error) {
      console.error("LLM completion error:", error);
      throw new Error("Failed to get LLM completion. Make sure the MCP host supports sampling.");
    }
  }
}

/**
 * Tool definitions for the MCP server
 */
const TOOLS = [
  {
    name: "init_codebase",
    description: `Initialize and index a codebase for AI mentoring. This tool:
- Crawls the directory structure (respecting .gitignore)
- Analyzes each file to extract summaries, imports, and exports
- Builds a manifest with file metadata and dependency graph
- Creates a vector index for semantic search

Run this before using generate_tutorial or search_codebase.`,
    inputSchema: {
      type: "object" as const,
      properties: {
        rootPath: {
          type: "string",
          description: "Absolute path to the root directory of the codebase to index",
        },
      },
      required: ["rootPath"],
    },
  },
  {
    name: "generate_tutorial",
    description: `Generate a comprehensive tutorial/learning guide for a codebase.
Creates a "Zero to Hero" tutorial with:
- Project overview and architecture
- Mermaid.js dependency diagrams
- Structured learning path (chapters)
- Key insights and patterns

Requires init_codebase to be run first.`,
    inputSchema: {
      type: "object" as const,
      properties: {
        rootPath: {
          type: "string",
          description: "Absolute path to the codebase root (must have been initialized)",
        },
        focusTopic: {
          type: "string",
          description: "Optional: Focus the tutorial on a specific topic or area (e.g., 'authentication', 'database')",
        },
      },
      required: ["rootPath"],
    },
  },
  {
    name: "search_codebase",
    description: `Perform semantic search across a codebase.
Uses vector embeddings to find relevant code sections based on natural language queries.

Returns:
- Matching code snippets with file paths and line numbers
- Relevance scores
- File context and summaries

Requires init_codebase to be run first.`,
    inputSchema: {
      type: "object" as const,
      properties: {
        rootPath: {
          type: "string",
          description: "Absolute path to the codebase root (must have been initialized)",
        },
        query: {
          type: "string",
          description: "Natural language query describing what you're looking for",
        },
      },
      required: ["rootPath", "query"],
    },
  },
];

/**
 * Create and configure the MCP server
 */
async function createServer(): Promise<Server> {
  const server = new Server(
    {
      name: "mcp-codebase",
      version: "1.0.0",
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  const llmClient = new MCPLLMClient(server);

  // Handle tool listing
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return { tools: TOOLS };
  });

  // Handle tool calls
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    try {
      switch (name) {
        case "init_codebase": {
          const { rootPath } = args as { rootPath: string };
          if (!rootPath) {
            throw new McpError(
              ErrorCode.InvalidParams,
              "rootPath is required"
            );
          }
          const result = await initCodebase(rootPath, llmClient);
          return {
            content: [{ type: "text", text: result }],
          };
        }

        case "generate_tutorial": {
          const { rootPath, focusTopic } = args as {
            rootPath: string;
            focusTopic?: string;
          };
          if (!rootPath) {
            throw new McpError(
              ErrorCode.InvalidParams,
              "rootPath is required"
            );
          }
          const result = await generateTutorial(rootPath, llmClient, focusTopic);
          return {
            content: [{ type: "text", text: result }],
          };
        }

        case "search_codebase": {
          const { rootPath, query } = args as {
            rootPath: string;
            query: string;
          };
          if (!rootPath || !query) {
            throw new McpError(
              ErrorCode.InvalidParams,
              "rootPath and query are required"
            );
          }
          const result = await searchCodebase(rootPath, query);
          return {
            content: [{ type: "text", text: result }],
          };
        }

        default:
          throw new McpError(
            ErrorCode.MethodNotFound,
            `Unknown tool: ${name}`
          );
      }
    } catch (error) {
      if (error instanceof McpError) {
        throw error;
      }
      
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text", text: `Error: ${message}` }],
        isError: true,
      };
    }
  });

  return server;
}

/**
 * Main entry point
 */
async function main(): Promise<void> {
  const server = await createServer();
  const transport = new StdioServerTransport();
  
  await server.connect(transport);
  
  console.error("MCP Codebase Mentor server started");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
