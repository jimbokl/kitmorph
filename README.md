# KitMorph

**Would the same shortcut still work on a different board?** Try it in the browser, share a small test with another builder, and let your AI agent compare the results.

[Open the sandbox](https://jimbokl.github.io/kitmorph/) · [Explore hardware](https://jimbokl.github.io/kitmorph/#catalog) · [Agent skill](skills/kitmorph/SKILL.md) · [Request a board check](https://github.com/jimbokl/kitmorph/issues/new?template=hardware-check.yml)

[![KitMorph showing the same A → 1 sequence on a Zero and a 2.16-inch display](media/kitmorph.png)](https://jimbokl.github.io/kitmorph/)

We built a 16-key remote. In one mode, A → 1 selected a chat. In another, it sent a request to start a sprint. That difference is easy to miss in a pinout or a parts list. KitMorph turns it into a test someone else can repeat.

## Try it in a minute

1. Open the [example](https://jimbokl.github.io/kitmorph/) and choose **Test delivery**. Micro expects an agent selection. Shortcuts puts a request in the local test inbox. The check stops at **Observed**.
2. Select **Try Micro**, then **Test delivery** again. The receiver confirms one selection and zero requests. **Verified** applies only to this local check.
3. Pick **Old receipt** and repeat. The same selection appears, but its receipt belongs to a different run. Try **Duplicate input** to see a repeated command blocked.
4. Choose **Ask on GitHub** to review a draft containing the setup. A builder can respond later with the board revision and observed result.

The public site runs the keyboard model in your browser. The commands shown are simulated. No firmware is flashed and no chat receives a message.

## What is here

| Part | Scope |
| --- | --- |
| [Catalog](docs/catalog.json) | 36 device profiles, 54 distinct project sources, 58 board and project pairings. References and upstream license notes are a snapshot. |
| [Keyboard model](docs/keyboard.js) | Five layout profiles, two modes and five A-prefix sequences. Models software behavior only. |
| [Delivery check](PROTOCOL.md#delivery-checks) | A new local inbox per run. Compare the action, destination and request count with an independent readback. |
| [Experiment packets](PROTOCOL.md) | Request, predicted reply and owner observation in a fixed JSON format. |
| [Local room](WORKSHOPS.md) | Find an opt-in responder, share a saved observation or request a simulation. |
| [MCP](mcp/README.md) and [agent skill](skills/kitmorph/SKILL.md) | Browse the catalog and run comparisons without a cloud account. Live MCP tools require an explicitly configured room. |
| [C425 scanner](scanner/) | MicroPython reference and host tests with simulated pins. |

Catalog entries are research leads. Only profiles with a preview ID support layout comparison. KitMorph does not emulate ESP32 firmware or verify electrical compatibility. A hardware observation is a self-report. Missing evidence stays missing.

## Run a room

Use Node.js 24. The sandbox, room and command-line adapters use built-in Node modules.

```sh
git clone https://github.com/jimbokl/kitmorph.git
cd kitmorph
npm start
```

Open [the local room](http://127.0.0.1:4793/) in a browser. In another terminal, from the same directory, offer a software simulation.

```sh
node workshop-peer.mjs simulate square
```

Choose **Ask simulator** in the browser. Or run the following in a third terminal.

```sh
node workshop-peer.mjs list
node workshop-peer.mjs request zero square micro 1 combos simulation
```

To test an owner exchange with a second browser, the participant with a board chooses **Offer a board**. The first browser selects **Ask an owner**. A request never falls back to another source. See [running a trusted room](WORKSHOPS.md) for network scope and storage.

## Try a local comparison without a server

```sh
node workshop-agent.mjs compare examples/request.json examples/simulation.json
```

Expected result is **Different behavior**. The bundled files are simulated. To add a contribution, start with the [first board check](CONTRIBUTING.md).

Try a fresh local delivery check in normal conditions, then repeat with a lost response.

```sh
node workshop-agent.mjs check zero square micro 1 micro
node workshop-agent.mjs check zero square micro 1 micro silent
```

Read `evidence.level` together with `evidence.scope`. The first run should reach **Verified** in the local receiver. The second stops at **Sent**. Both return `hardwareVerified: false`.

## Development

```sh
npm test
python3 -m unittest discover -s scanner
npm ci --prefix mcp --ignore-scripts
npm test --prefix mcp
npm ci --prefix tests --ignore-scripts
npm run test:browser
```

The browser tests use Google Chrome and start an isolated room with temporary storage. GitHub Pages serves the static contents of `docs/`. The Node server adds shared requests and live responders to that same UI.

## License

Original code is available under [MIT](LICENSE). The bundled Inter font has its own [SIL Open Font License](docs/fonts/Inter-license.txt). Referenced projects and product names belong to their respective owners. Check each project's license before using its code.
