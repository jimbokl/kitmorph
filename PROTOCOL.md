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

## Real hardware

Use an existing test fixture or a build with outbound actions disabled. Check the exact model, board revision, firmware and mode. Never run unknown firmware, approve requests or send commands to reproduce a result. If the necessary evidence is missing, decline. Report discrepancies with the exact settings used. The C425 scanner on its own can observe contact pairs, not application delivery.
