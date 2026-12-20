import type { ToolClient, Tool, ToolResult } from '../types/index.js';
declare class InProcessToolClient implements ToolClient {
    #private;
    private constructor();
    static create({ schemaPaths, serverParams, resolveBases, requestTimeoutMs }: {
        schemaPaths: string[];
        serverParams?: Record<string, string>;
        resolveBases?: string[];
        requestTimeoutMs: number;
    }): Promise<InProcessToolClient>;
    static fromSchemas({ schemas, serverParams, requestTimeoutMs }: {
        schemas: any[];
        serverParams?: Record<string, string>;
        requestTimeoutMs: number;
    }): Promise<InProcessToolClient>;
    listTools(): Promise<{
        tools: Tool[];
    }>;
    callTool({ name, arguments: args }: {
        name: string;
        arguments: Record<string, unknown>;
    }): Promise<ToolResult>;
    close(): Promise<void>;
}
export { InProcessToolClient };
//# sourceMappingURL=InProcessToolClient.d.ts.map