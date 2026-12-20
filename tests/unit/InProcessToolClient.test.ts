import { describe, test, expect, vi } from 'vitest'


const { mockLoadSchema, mockPrepareServerTool } = vi.hoisted( () => {
    return {
        mockLoadSchema: vi.fn(),
        mockPrepareServerTool: vi.fn()
    }
} )

vi.mock( 'flowmcp', () => {
    return {
        FlowMCP: {
            loadSchema: mockLoadSchema,
            prepareServerTool: mockPrepareServerTool
        }
    }
} )

import { InProcessToolClient } from '../../src/client/InProcessToolClient.js'


describe( 'InProcessToolClient', () => {

    describe( 'create', () => {
        test( 'loads v4 schemas and prepares tools', async () => {
            mockLoadSchema.mockReset()
            mockPrepareServerTool.mockReset()

            mockLoadSchema.mockResolvedValueOnce( {
                main: { version: '4.0.0', namespace: 'test', tools: { getList: { description: 'Get list' } } },
                handlerMap: {}
            } )

            mockPrepareServerTool.mockReturnValueOnce( {
                toolName: 'get_list_test',
                description: 'Get list',
                zod: { type: 'object' },
                func: vi.fn()
            } )

            const client = await InProcessToolClient.create( {
                schemaPaths: [ '/path/to/schema.mjs' ],
                requestTimeoutMs: 5000
            } )

            expect( mockLoadSchema ).toHaveBeenCalledWith( { filePath: '/path/to/schema.mjs', resolveBases: [] } )
            expect( mockPrepareServerTool ).toHaveBeenCalledTimes( 1 )
            expect( mockPrepareServerTool ).toHaveBeenCalledWith( expect.objectContaining( { timeout: 5000 } ) )
            expect( client ).toBeDefined()
        } )


        test( 'rejects a missing requestTimeoutMs with MAS_REQUEST_TIMEOUT_INVALID before loading', async () => {
            mockLoadSchema.mockReset()
            mockPrepareServerTool.mockReset()

            await expect(
                InProcessToolClient.create( { schemaPaths: [ '/path/to/schema.mjs' ] } as any )
            ).rejects.toThrow( 'requestTimeoutMs is required' )
            expect( mockLoadSchema ).not.toHaveBeenCalled()
        } )


        test( 'rejects a requestTimeoutMs that is not a positive whole number', async () => {
            await expect(
                InProcessToolClient.create( { schemaPaths: [], requestTimeoutMs: 0 } )
            ).rejects.toThrow( 'requestTimeoutMs is required' )
            await expect(
                InProcessToolClient.create( { schemaPaths: [], requestTimeoutMs: 1.5 } )
            ).rejects.toThrow( 'requestTimeoutMs is required' )
        } )


        test( 'forwards resolveBases (the allowed-libraries folder) to the loader', async () => {
            mockLoadSchema.mockReset()
            mockPrepareServerTool.mockReset()

            mockLoadSchema.mockResolvedValueOnce( {
                main: { version: '4.0.0', namespace: 'test', tools: {} },
                handlerMap: {}
            } )

            await InProcessToolClient.create( {
                schemaPaths: [ '/path/to/schema.mjs' ],
                resolveBases: [ '/opt/flowmcp/allowed-libraries' ],
                requestTimeoutMs: 5000
            } )

            expect( mockLoadSchema ).toHaveBeenCalledWith( { filePath: '/path/to/schema.mjs', resolveBases: [ '/opt/flowmcp/allowed-libraries' ] } )
        } )


        test( 'reports a schema the loader rejected as MAS_SCHEMA_INVALID with the loader messages', async () => {
            mockLoadSchema.mockReset()
            mockPrepareServerTool.mockReset()

            mockLoadSchema.mockResolvedValueOnce( {
                status: false,
                messages: [ 'SEC001 /path/to/bad.mjs: Forbidden pattern "import" found at line 1' ],
                main: null,
                handlerMap: {}
            } )

            await expect(
                InProcessToolClient.create( { schemaPaths: [ '/path/to/bad.mjs' ], requestTimeoutMs: 5000 } )
            ).rejects.toThrow( 'SEC001' )
            expect( mockPrepareServerTool ).not.toHaveBeenCalled()
        } )


        test( 'rejects v2 schemas with MAS_SCHEMA_VERSION error', async () => {
            mockLoadSchema.mockReset()
            mockPrepareServerTool.mockReset()

            mockLoadSchema.mockResolvedValueOnce( {
                main: { version: '2.0.0', namespace: 'old', routes: { getOld: {} } },
                handlerMap: {}
            } )

            await expect(
                InProcessToolClient.create( { schemaPaths: [ '/path/to/old.mjs' ], requestTimeoutMs: 5000 } )
            ).rejects.toThrow( 'not v4' )
        } )


        test( 'rejects schemas without version', async () => {
            mockLoadSchema.mockReset()
            mockPrepareServerTool.mockReset()

            mockLoadSchema.mockResolvedValueOnce( {
                main: { namespace: 'noversion', tools: { getThing: {} } },
                handlerMap: {}
            } )

            await expect(
                InProcessToolClient.create( { schemaPaths: [ '/path/to/noversion.mjs' ], requestTimeoutMs: 5000 } )
            ).rejects.toThrow( 'not v4' )
        } )


        test( 'loads multiple schemas', async () => {
            mockLoadSchema.mockReset()
            mockPrepareServerTool.mockReset()

            mockLoadSchema
                .mockResolvedValueOnce( {
                    main: { version: '4.0.0', namespace: 'a', tools: { getA: { description: 'A' } } },
                    handlerMap: {}
                } )
                .mockResolvedValueOnce( {
                    main: { version: '4.0.0', namespace: 'b', tools: { getB: { description: 'B' } } },
                    handlerMap: {}
                } )

            mockPrepareServerTool
                .mockReturnValueOnce( { toolName: 'get_a_a', description: 'A', zod: {}, func: vi.fn() } )
                .mockReturnValueOnce( { toolName: 'get_b_b', description: 'B', zod: {}, func: vi.fn() } )

            const client = await InProcessToolClient.create( {
                schemaPaths: [ '/a.mjs', '/b.mjs' ],
                requestTimeoutMs: 5000
            } )

            expect( mockLoadSchema ).toHaveBeenCalledTimes( 2 )
            expect( mockPrepareServerTool ).toHaveBeenCalledTimes( 2 )

            const { tools } = await client.listTools()

            expect( tools ).toHaveLength( 2 )
        } )
    } )


    describe( 'listTools', () => {
        test( 'returns all prepared tools', async () => {
            mockLoadSchema.mockReset()
            mockPrepareServerTool.mockReset()

            mockLoadSchema.mockResolvedValueOnce( {
                main: { version: '4.0.0', namespace: 'test', tools: { getA: { description: 'A' }, getB: { description: 'B' } } },
                handlerMap: {}
            } )

            mockPrepareServerTool
                .mockReturnValueOnce( { toolName: 'get_a_test', description: 'A', zod: { type: 'object' }, func: vi.fn() } )
                .mockReturnValueOnce( { toolName: 'get_b_test', description: 'B', zod: { type: 'object' }, func: vi.fn() } )

            const client = await InProcessToolClient.create( { schemaPaths: [ '/test.mjs' ], requestTimeoutMs: 5000 } )
            const { tools } = await client.listTools()

            expect( tools ).toHaveLength( 2 )
            expect( tools[ 0 ].name ).toBe( 'get_a_test' )
            expect( tools[ 1 ].name ).toBe( 'get_b_test' )
        } )


        test( 'returns empty array for no schemas', async () => {
            mockLoadSchema.mockReset()
            mockPrepareServerTool.mockReset()

            const client = await InProcessToolClient.create( { schemaPaths: [], requestTimeoutMs: 5000 } )
            const { tools } = await client.listTools()

            expect( tools ).toHaveLength( 0 )
        } )
    } )


    describe( 'callTool', () => {
        test( 'calls the correct tool function', async () => {
            mockLoadSchema.mockReset()
            mockPrepareServerTool.mockReset()

            const mockFunc = vi.fn().mockResolvedValue( {
                content: [ { type: 'text', text: 'Result: test' } ]
            } )

            mockLoadSchema.mockResolvedValueOnce( {
                main: { version: '4.0.0', namespace: 'test', tools: { getData: { description: 'Get data' } } },
                handlerMap: {}
            } )

            mockPrepareServerTool.mockReturnValueOnce( {
                toolName: 'get_data_test',
                description: 'Get data',
                zod: { type: 'object' },
                func: mockFunc
            } )

            const client = await InProcessToolClient.create( { schemaPaths: [ '/test.mjs' ], requestTimeoutMs: 5000 } )
            const result = await client.callTool( { name: 'get_data_test', arguments: { query: 'test' } } )

            expect( mockFunc ).toHaveBeenCalledWith( { query: 'test' } )
            expect( result.content[ 0 ].text ).toContain( 'test' )
        } )


        test( 'returns error for unknown tool', async () => {
            mockLoadSchema.mockReset()
            mockPrepareServerTool.mockReset()

            const client = await InProcessToolClient.create( { schemaPaths: [], requestTimeoutMs: 5000 } )
            const result = await client.callTool( { name: 'unknown', arguments: {} } )

            expect( result.isError ).toBe( true )
            expect( result.content[ 0 ].text ).toContain( 'Unknown tool' )
        } )
    } )


    describe( 'close', () => {
        test( 'is a no-op that does not throw', async () => {
            mockLoadSchema.mockReset()
            mockPrepareServerTool.mockReset()

            const client = await InProcessToolClient.create( { schemaPaths: [], requestTimeoutMs: 5000 } )

            await expect( client.close() ).resolves.toBeUndefined()
        } )
    } )

} )
