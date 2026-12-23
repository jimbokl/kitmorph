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

The default tools are kitmorph_catalog, kitmorph_compare and kitmorph_check_reply. Try asking your agent to compare A → 1 on zero in micro and square in combos. The adapter loads only the local model and catalog.

Setting KITMORPH_ROOM in the server process environment also enables kitmorph_available and kitmorph_request. Only point it at a trusted [room](../WORKSHOPS.md). The latter tool shares test settings with one opt-in responder. Allow at least 125 seconds in the client for human replies. The agent should request only the type of evidence you authorized.

Run `npm test --prefix mcp` to check interoperability with the SDK.
