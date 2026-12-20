import { FlowMCP } from 'flowmcp'

import { Logger } from '../logging/Logger.js'
import { MASError, MAS_ERROR_CODES } from '../errors/MASError.js'
import type { ToolClient, Tool, ToolResult } from '../types/index.js'


class InProcessToolClient implements ToolClient {
    #tools: Map<string, { name: string, description: string, inputSchema: any, func: ( args: any ) => Promise<any> }>


    private constructor() {
        this.#tools = new Map()
    }


    // resolveBases: folders whose node_modules hold the packages a schema declares in
    // requiredLibraries — pass the allowed-libraries folder. Core never falls back to the
    // server's own dependencies: without a base, a schema that needs a package fails with
    // LIB-003 (allowed Node built-ins such as zlib or crypto need no base).
    // requestTimeoutMs: time limit per tool call in milliseconds, handed to core as `timeout`.
    // Required, no default: a missing or invalid value stops the client before any tool is prepared.
    static async create( { schemaPaths, serverParams = {}, resolveBases = [], requestTimeoutMs }: { schemaPaths: string[], serverParams?: Record<string, string>, resolveBases?: string[], requestTimeoutMs: number } ): Promise<InProcessToolClient> {
        InProcessToolClient.#validateRequestTimeout( { requestTimeoutMs } )
        const client = new InProcessToolClient()
        await client.#loadSchemas( { schemaPaths, serverParams, resolveBases, requestTimeoutMs } )

        return client
    }


    static async fromSchemas( { schemas, serverParams = {}, requestTimeoutMs }: { schemas: any[], serverParams?: Record<string, string>, requestTimeoutMs: number } ): Promise<InProcessToolClient> {
        InProcessToolClient.#validateRequestTimeout( { requestTimeoutMs } )
        const client = new InProcessToolClient()
        await client.#loadPreloadedSchemas( { schemas, serverParams, requestTimeoutMs } )

        return client
    }


    static #validateRequestTimeout( { requestTimeoutMs }: { requestTimeoutMs: unknown } ) {
        if( Number.isInteger( requestTimeoutMs ) && ( requestTimeoutMs as number ) > 0 ) {
            return
        }

        throw new MASError( {
            code: MAS_ERROR_CODES.REQUEST_TIMEOUT_INVALID,
            message: `requestTimeoutMs is required and must be a positive whole number of milliseconds. Found: ${String( requestTimeoutMs )}`,
            details: { requestTimeoutMs }
        } )
    }


    async #loadSchemas( { schemaPaths, serverParams, resolveBases, requestTimeoutMs }: { schemaPaths: string[], serverParams: Record<string, string>, resolveBases: string[], requestTimeoutMs: number } ) {
        for( const schemaPath of schemaPaths ) {
            const loaded = await FlowMCP.loadSchema( { filePath: schemaPath, resolveBases } )
            const { main, handlerMap } = loaded

            // The loader rejects a schema (e.g. a forbidden pattern found by the security
            // scan) with status false and no main — report it instead of failing on main.version.
            if( loaded.status === false || !main ) {
                const messages = Array.isArray( loaded.messages ) ? loaded.messages : []

                throw new MASError( {
                    code: MAS_ERROR_CODES.SCHEMA_INVALID,
                    message: `Schema "${schemaPath}" was rejected by the FlowMCP loader: ${messages.join( '; ' ) || 'no main export'}`,
                    details: { schemaPath, messages }
                } )
            }

            if( !main.version || !/^4\.\d+\.\d+$/.test( main.version ) ) {
                throw new MASError( {
                    code: MAS_ERROR_CODES.SCHEMA_VERSION,
                    message: `Schema "${schemaPath}" is not v4 (expected version 4.x.y). Found version: ${main.version || 'undefined'}`,
                    details: { schemaPath, version: main.version }
                } )
            }

            const toolNames = Object.keys( main[ 'tools' ] || {} )

            for( const routeName of toolNames ) {
                const { toolName, description, zod, func } = FlowMCP
                    .prepareServerTool( { main, handlerMap, serverParams, routeName, timeout: requestTimeoutMs } )

                this.#tools.set( toolName, { name: toolName, description, inputSchema: zod, func } )
            }
        }
    }


    async #loadPreloadedSchemas( { schemas, serverParams, requestTimeoutMs }: { schemas: any[], serverParams: Record<string, string>, requestTimeoutMs: number } ) {
        for( const schema of schemas ) {
            const main = schema
            const rawHandlers = schema.handlers || {}
            const handlerMap = typeof rawHandlers === 'function' ? rawHandlers( { sharedLists: {}, libraries: {} } ) : rawHandlers

            if( !main.version || !/^4\.\d+\.\d+$/.test( main.version ) ) {
                throw new MASError( {
                    code: MAS_ERROR_CODES.SCHEMA_VERSION,
                    message: `Schema "${main.namespace}" is not v4 (expected version 4.x.y). Found version: ${main.version || 'undefined'}`,
                    details: { namespace: main.namespace, version: main.version }
                } )
            }

            const toolNames = Object.keys( main[ 'tools' ] || {} )

            for( const routeName of toolNames ) {
                try {
                    const { toolName, description, zod, func } = FlowMCP
                        .prepareServerTool( { main, handlerMap, serverParams, routeName, timeout: requestTimeoutMs } )

                    this.#tools.set( toolName, { name: toolName, description, inputSchema: zod, func } )
                } catch( err: any ) {
                    Logger.warn( 'InProcessToolClient', `Skipping tool "${main.namespace}/${routeName}": ${err.message}` )
                }
            }
        }
    }


    async listTools(): Promise<{ tools: Tool[] }> {
        const tools = [ ...this.#tools.values() ]
            .map( ( { name, description, inputSchema } ) => {
                return { name, description, inputSchema }
            } )

        return { tools }
    }


    async callTool( { name, arguments: args }: { name: string, arguments: Record<string, unknown> } ): Promise<ToolResult> {
        const tool = this.#tools.get( name )

        if( !tool ) {
            return {
                content: [ { type: 'text', text: `Error: Unknown tool "${name}"` } ],
                isError: true
            }
        }

        const raw = await tool.func( args )

        if( raw && raw.content && Array.isArray( raw.content ) ) {
            return raw
        }

        if( raw && raw.status !== undefined ) {
            const text = raw.data
                ? JSON.stringify( raw.data )
                : raw.dataAsString || JSON.stringify( raw )

            return {
                content: [ { type: 'text', text } ],
                isError: !raw.status
            }
        }

        return {
            content: [ { type: 'text', text: JSON.stringify( raw ) } ],
            isError: false
        }
    }


    async close(): Promise<void> {
        // no-op — in-process, nothing to close
    }
}


export { InProcessToolClient }
