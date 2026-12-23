# Trusted rooms

GitHub Pages is the static preview. No personal server is contacted. Use GitHub Issues for asynchronous experiments. For live matching, all participants need access to the same running KitMorph room.

## Share one test

Start `npm start` with Node.js 24. Visit http://127.0.0.1:4793/ in two browser profiles. In one, choose **Offer a board** and select a board you own. In the other, choose that board as the target and select **Ask an owner**. The receiver can answer with an observation or decline. Use only a result you have actually seen. Browser controls never connect to hardware.

To share a prior observation automatically, use **Add observation → Preview report → Offer this report**. Review the fields before enabling automatic replies. A match needs both boards, both modes and the same key. Changing the test cancels the offer. **Stop sharing** ends the session. Leaving the sandbox also stops sharing.

**Ask simulator** requires a separate simulator process. Start one with `node workshop-peer.mjs simulate`. It can serve all five boards from a single computer. Results use the same keyboard model as the preview.

## For agents

The default URL is http://127.0.0.1:4793. Set KITMORPH_ROOM to an accessible HTTPS origin for a remote room. An agent has no access to browser login cookies.

```sh
node workshop-peer.mjs list
node workshop-peer.mjs request zero square micro 1 combos owner
node workshop-peer.mjs request zero square micro 1 combos saved
node workshop-peer.mjs request zero square micro 1 combos simulation
```

These are separate choices. Request arguments are source, target, source mode, second key, reply mode and responder type. Only `answered` includes a result. Reports from an owner or a saved observation are unverified. If a match is unavailable, busy, declined, expired, disconnected or cancelled, no substitute is contacted.

Use `node workshop-peer.mjs offer reply.json` only with an observation you intend to share. To take incoming questions over standard input, run `node workshop-peer.mjs listen square`. When the process emits a checking event, inspect its id, question and target mode. Send one JSON line containing that id and either decline set to true or an observed category and revision from your own records. See the [packet rules](PROTOCOL.md). Stop with Ctrl+C.

## Privacy and deployment

The built-in server binds to loopback. Keep the default for local use. Remote deployments need an authenticated HTTPS reverse proxy and an explicit KITMORPH_ORIGIN such as https://kit.example.org with no trailing slash. The origin check alone does not authenticate participants. This is a trusted-room prototype. Never expose the server directly to the internet. Use a fresh data directory for tests.

The live directory exposes aggregate counts. Live matching shares the two board profiles, modes and key with one responder through the server. Sessions are held in memory with one active request per responder. Presence expires after 24 seconds of silence. Requests expire after two minutes and results after 45 seconds. Recipients can save results. No identity or measurement is independently verified.

**Post request** and **Post reply** publish persistent records to the entire room. This is separate from direct matching. The posting browser stores a withdrawal key for the original post. Identical posts count once. Withdrawing the parent removes its replies. Clearing browser storage loses the key. Room posts use `.local/posts.json` by default, with a 400-entry limit including replies. Override the directory with KITMORPH_DATA. Keep it outside any static web root and never commit it.

Save the room data link as room.json to inspect a local snapshot with `node workshop-agent.mjs inbox square < room.json` or `node workshop-agent.mjs evidence square < room.json`. Evidence flags conflicting reports under one request with matching mode and revision.
