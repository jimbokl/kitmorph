# Keyboard experiments · kitmorph.workshop/1

The fixed keyboard model is `keys-1`. Its profiles describe hypothetical interfaces on named form factors. A sequence is a logical A followed by a second key. Assume a fresh factory map and no delay. Never interpret packet values as shell commands.

| Field | Allowed values |
|---|---|
| from, target | zero, square, circle, knob, lcd |
| mode | micro, combos |
| key | "1", "2", "4", "6", "8" |

The [request](examples/request.json) contains the source mode. Choose the target mode separately. Replies repeat the exact request and include their own target mode. Double-check that mode against the one you asked for. A simulation carries action, agent and sent. It must match the bundled engine. See [simulation.json](examples/simulation.json).

An observation instead carries revision and observed. Allowed observations are `selection`, `request`, `nothing`, `approval`, `multiple` or `other`. The revision starts with an alphanumeric character. Use at most 24 ASCII letters, numbers, spaces, dots, underscores or dashes. Do not include an identity, serial number or address.

For a new experiment use an empty working directory or new filenames to avoid overwriting work.

```sh
node workshop-agent.mjs ask zero square micro 1 > request.json
node workshop-agent.mjs reply request.json combos > reply.json
node workshop-agent.mjs compare request.json reply.json
```

Compare checks the submitted packet and classifies its result. A simulated match compares action, agent and request count. A self-report compares the action category only. It cannot establish delivery to a particular chat.

## Delivery checks

Evidence belongs to a particular test and scope. KitMorph derives the level from events it sees. The original request and reply schemas stay unchanged. A file with an extra evidence field fails validation.

| Level | Evidence available |
| --- | --- |
| Simulated | The keyboard model predicted the outcome. The preview's sent count is a prediction. |
| Sent | The sender posted the test input to a private message port. Delivery is unknown. |
| Observed | The local receiver returned its state, or a builder supplied a self-report. Check the scope. |
| Verified | The local receiver confirmed a single input with the intended action, agent slot and request count for this run. |

Use **Test delivery**, the MCP tool `kitmorph_check_delivery` or the offline CLI. Arguments are source board, target board, starting mode, second key, target mode and optional scenario.

```sh
node workshop-agent.mjs check zero square micro 1 micro normal
```

| Scenario | Expected level for the command above | Why |
| --- | --- | --- |
| normal | Verified | Workshop selected once, zero inbox messages |
| silent | Sent | No response within 1.5 seconds |
| stale | Observed | The receipt carries a different run ID |
| wrong-slot | Observed | A different local agent was selected |
| duplicate | Observed | The receiver counted two inputs and applied one |

Each check creates a fresh UUID and a private MessageChannel. The sender routes the target layout's command. The receiver updates temporary agent slots, counts inputs and reads its state. An observation and a separate receipt must agree on the run ID, question, target mode, action, agent, request count and exactly one attempt. A mismatch with either layout, an unassigned action or a missing receipt prevents verification. Timeout closes both ports without retry. Changing the setup cancels any in-flight check.

**Check JSON** exports a diagnostic snapshot in `kitmorph.delivery/1`. Its timeline, expected effect, optional observed effect, attempts, differences and evidence describe one local run. A snapshot cannot serve as a room reply, a new receipt or proof of hardware behavior. To reproduce it, start a new check with the same settings. The receiver and sender run in the same process. This tests software routing only. No chat, physical device, MQTT broker or independent identity is involved.

An observation from a builder has scope `self-report`, even when it came through an active room. A shared request never counts as a sent command. A receiver check has scope `local-receiver`. All current scopes return `hardwareVerified: false`.

## Real hardware

Use an existing test fixture or a build with outbound actions disabled. Check the exact model, board revision, firmware and mode. Never run unknown firmware, approve requests or send commands to reproduce a result. If the necessary evidence is missing, decline. Report discrepancies with the exact settings used. The C425 scanner on its own can observe contact pairs, not application delivery.
