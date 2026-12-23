# KitMorph MCP server

From the checkout root, run `npm ci --prefix mcp --ignore-scripts`. Use a client supporting MCP over standard input and output. Replace the sample path with the absolute path to this checkout.

```json
{
  "mcpServers": {
    "kitmorph": {
      "command": "node",
      "args": ["/path/to/kitmorph/mcp/server.mjs"]
    }
  }
}
```

The default tools are kitmorph_catalog, kitmorph_compare, kitmorph_check_reply and kitmorph_check_delivery. Try asking your agent to compare A → 1 on zero in micro and square in combos.

For a [local delivery check](../PROTOCOL.md#delivery-checks), call `kitmorph_check_delivery` with these arguments.

```json
{"from":"zero","target":"square","mode":"micro","key":"1","replyMode":"micro","scenario":"normal"}
```

This tests a temporary software inbox with no live actions. Inspect `evidence.level`, `evidence.scope` and `evidence.reason`. A saved self-report stays Observed. Verified applies only to this local receiver. The tool never sends messages to a chat or connects to a board.

Setting KITMORPH_ROOM in the server process environment also enables kitmorph_available and kitmorph_request. Only point it at a trusted [room](../WORKSHOPS.md). The latter tool shares test settings with one opt-in responder. Allow at least 125 seconds in the client for human replies. The agent should request only the type of evidence you authorized.

Run `npm test --prefix mcp` to check interoperability with the SDK.
