# Contribute a board check

A useful first contribution is one reproducible observation. Open [the sandbox](https://jimbokl.github.io/kitmorph/), pick a board you know and compare how a sequence behaves in two modes. Look for an existing [issue](https://github.com/jimbokl/kitmorph/issues) for the model before creating another.

1. State the exact board and firmware revision, interface and mode.
2. Include the starting state, input sequence and what you expected.
3. Report what actually happened and how you observed it. Explicitly label a simulation or a physical observation. Negative results are welcome.
4. Redact personal data, credentials, device IDs and raw logs. Never run a real approval or outbound action for a test.

To add a device, edit [the catalog](docs/catalog.json). Use a stable unique ID, manufacturer documentation and the project source. Separate different model revisions. Add a preview ID only after implementing and testing a corresponding model. Link to third-party assets instead of uploading them.

For patches, run the checks listed in the [README](README.md). Include a failure case when changing the model or the relay. Changes to key behavior require an engine version change. Keep offline checks free of hardware and account dependencies.
