# Intesta for n8n

> The 0.1.2 candidate uses REST only: Search, Get Facts, Get Passport Descriptor and Ask. The REST descriptor returns the passport hash, attestation and signature when supplied, without fact rows. It does not independently verify the signature. For a full public passport, import the [built-in MCP Client workflow](examples/intesta-passport-builtin-mcp.json). If a 0.1.1 workflow used Get Passport, replace that step before upgrading. Inspect the built-in node output and adapt downstream mappings; the built-in client does not establish independent verification of the business claims.

Read-only community node for Intesta's public registry. [Version 0.1.1 is published on npm](https://www.npmjs.com/package/n8n-nodes-intesta/v/0.1.1) with GitHub build provenance. It is **not officially verified by n8n**. The submission is at **Changes required** after automated pre-checks. The package uses n8n's built-in request helper and has no installed runtime dependencies or Intesta credentials.

For self-hosted n8n, use **Settings → Community nodes → Install**, then enter `n8n-nodes-intesta@0.1.1`. If community installation is unavailable, use the [built-in HTTP Request or MCP guide](https://github.com/agentlabbusiness/intesta-public/blob/main/docs/n8n.md#dedicated-community-node).

## Operations
- **Search** finds published entries with a query and optional limit/offset.
- **Get Facts** reads the public facts list for a DNS hostname. This is not a signed passport.
- **Ask** sends a question in the agent channel and returns the original evidence/refusal envelope. Branch on its `outcome` or `refused`, not text. Only the exact `answered` outcome should be treated as a current answer by default. An unknown domain can be HTTP 404; stale/unattested business outcomes are distinct from transport errors.

Never send credentials, customer records or secrets in search terms or questions. The service URL is fixed to `https://intesta.io`. Access to any authority-protected endpoints, writes, ingestion, evidence mutation, decisions and payments is out of scope.

## Local validation
1. Run `npm ci`, `npm test` and `npm pack --dry-run` with a supported Node version.
2. Install a locally built tarball only on a disposable self-hosted n8n instance or load it as a custom development node. Import `examples/intesta-community-read.json` and run the manual trigger. No credentials or production side effects are needed.
3. For n8n without the community node installed, import `examples/intesta-refusal-builtin.json`. This example sends a public synthetic question to the built-in HTTP Request node and demonstrates the explicit refusal branch. Use a valid published domain for either example.
4. Review the [public Intesta docs](https://intesta.io/developers) and [response contract](https://intesta.io/docs).

## Facts-or-review examples v1

The two credential-free demos are `examples/intesta-facts-or-review-v1.json` (built-in HTTP Request) and `examples/intesta-node-routing-v1.json` (community node). Both start manually and use a harmless unsupported public question by default. Change the question to suit a known published domain. They perform no downstream action.

- **Use facts** requires `answered`, explicit `refused:false` and `stale:false`, nonempty facts, and a known evidence class: `owner_claimed`, `document_backed`, or `independently_verified`. Those are not equivalent assurance levels: keep each label and source.
- **Review fact result** receives business refusals, stale or incomplete responses, and a public `auto_collected` fact even when Intesta returns `answered`. This is a conservative workflow policy, not a change to the Intesta API.
- **Report request failure** receives HTTP or transport errors separately. An unknown domain (HTTP 404) is not the same as a missing fact on a known domain (HTTP 200 refusal).

Use `test/run-matrix-e2e.sh` for the network-isolated real n8n runtime test. With `INTESTA_CORE_CAPTURE` it replays exact synthetic response envelopes captured from the verified PostgreSQL-backed core. Only HTTP 503 and timeout are transport injections. There is no Saim or Apify dependency.

[GitHub publication record](https://github.com/agentlabbusiness/n8n-nodes-intesta/actions/runs/48391170243). npm provenance verifies the source of the package, not the content of an Intesta passport or n8n's approval.
