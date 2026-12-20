import { InProcessToolClient } from '../client/InProcessToolClient.js'
import { CompositeToolClient } from '../client/CompositeToolClient.js'
import { SubAgentToolClient } from '../client/SubAgentToolClient.js'
import { Logger } from '../logging/Logger.js'
import type { ToolClient, ElicitCallback } from '../types/index.js'


class ToolRegistry {
    #tools: Map<string, any>


    constructor( { tools }: { tools: Map<string, any> } ) {
        this.#tools = tools
    }


    static create( { toolConfigs }: { toolConfigs: any[] } ) {
        const tools = new Map()

        toolConfigs
            .forEach( ( config ) => {
                const { name } = config

                tools.set( name, config )
            } )

        const registry = new ToolRegistry( { tools } )

        return { registry }
    }


    listTools() {
        const tools = [ ...this.#tools.values() ]
            .map( ( config ) => {
                const { name, description, inputSchema, execution } = config

                const entry: Record<string, any> = { name, description, inputSchema }

                if( execution ) {
                    entry.execution = execution
                }

                return entry
            } )

        return { tools }
    }


    getToolConfig( { name }: { name: string } ) {
        const toolConfig = this.#tools.get( name ) || null

        return { toolConfig }
    }


    async createToolClient( { name, onElicit }: { name: string, onElicit?: ElicitCallback } ): Promise<{ toolClient: ToolClient | null }> {
        const { toolConfig } = this.getToolConfig( { name } )

        if( !toolConfig ) {
            return { toolClient: null }
        }

        const { toolSources } = toolConfig

        if( !toolSources || toolSources.length === 0 ) {
            return { toolClient: null }
        }

        const clients: ToolClient[] = []

        const clientPromises = toolSources
            .map( async ( source: any ) => {
                const client = ToolRegistry.#createClientFromSource( { source } )

                if( client && ( client as any ).connect ) {
                    await ( client as any ).connect( { onElicit } )
                }

                return client
            } )

        const resolvedClients = await Promise.all( clientPromises )
        resolvedClients
            .filter( Boolean )
            .forEach( ( client ) => { clients.push( client as ToolClient ) } )

        if( clients.length === 0 ) {
            return { toolClient: null }
        }

        if( clients.length === 1 ) {
            const toolClient = clients[ 0 ]

            return { toolClient }
        }

        const toolClient = new CompositeToolClient( { clients } )

        return { toolClient }
    }


    static fromManifest( { manifest, toolSources }: { manifest: Record<string, any>, toolSources: any[] } ) {
        const agentConfig = {
            systemPrompt: manifest[ 'systemPrompt' ] as string,
            model: manifest[ 'model' ] as string,
            maxRounds: manifest[ 'maxRounds' ] as number,
            maxTokens: manifest[ 'maxTokens' ] as number
        }

        const name = manifest[ 'name' ] as string
        const description = manifest[ 'description' ] as string
        const inputSchema = manifest[ 'inputSchema' ] || {
            type: 'object',
            properties: {
                query: {
                    type: 'string',
                    description: 'Input query for the agent'
                }
            },
            required: [ 'query' ]
        }

        const toolConfig = {
            name,
            description,
            inputSchema,
            agent: agentConfig,
            toolSources,
            elicitation: manifest[ 'elicitation' ] || undefined,
            _manifest: manifest
        }

        return { toolConfig }
    }


    static async #createClientFromSource( { source }: { source: any } ): Promise<ToolClient | null> {
        const { type } = source

        if( type === 'flowmcp' ) {
            const { schemaPaths, schemas, serverParams, resolveBases, requestTimeoutMs } = source

            if( schemas && schemas.length > 0 ) {
                const toolClient = await InProcessToolClient.fromSchemas( {
                    schemas,
                    serverParams: serverParams || {},
                    requestTimeoutMs
                } )

                return toolClient
            }

            const toolClient = await InProcessToolClient.create( {
                schemaPaths: schemaPaths || [],
                serverParams: serverParams || {},
                resolveBases: resolveBases || [],
                requestTimeoutMs
            } )

            return toolClient
        }

        if( type === 'mcp-remote' ) {
            const { url, name } = source
            const toolClient = new SubAgentToolClient( { url, name } )

            return toolClient
        }

        Logger.warn( 'ToolRegistry', `Unknown tool source type: "${type}" — skipping` )

        return null
    }
}


export { ToolRegistry }
