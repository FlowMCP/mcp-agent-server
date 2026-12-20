# Changelog

All notable changes to mcp-agent-server are documented here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed (BREAKING)
- Every FlowMCP tool source needs `requestTimeoutMs` (time limit per tool call in milliseconds, no default); `AgentToolsServer.fromManifest` needs it when `schemas` is given. It is handed to core as `timeout`. A missing or invalid value fails with the new code `MAS_REQUEST_TIMEOUT_INVALID`; a tool that does not answer in time returns `Timeout: no answer within <n> ms`.
- flowmcp-core pin bumped to `5e3fa86` (required time limit per tool call).

### Changed
- AgentLoop: `ask_user` tool description, message description, fields description, and elicitation cancel response translated DE → EN.

## [2.0.0]

### Added
- AgentLoop with elicitation (`ask_user` tool), max-rounds guard, round-log callback.
- A2A protocol support (`./a2a` export).
- ToolClient with FlowMCP schema-driven tool execution.
- Logger with environment-based default log level.

### Notes
- Retrospective entry — pre-CHANGELOG history captured via git log only.
