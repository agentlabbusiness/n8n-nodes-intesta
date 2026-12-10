# Intesta integration and release status

> The 0.1.2 candidate uses REST only: Search, Get Facts, Get Passport Descriptor and Ask. The REST descriptor returns the passport hash, attestation and signature when supplied, without fact rows. It does not independently verify the signature. For a full public passport, import the [built-in MCP Client workflow](../examples/intesta-passport-builtin-mcp.json). If a 0.1.1 workflow used Get Passport, replace that step before upgrading. Inspect the built-in node output and adapt downstream mappings; the built-in client does not establish independent verification of the business claims.


Start with the [built-in integration guide](https://github.com/agentlabbusiness/intesta-public/blob/main/docs/n8n.md) and its importable workflow. The public example defaults to a reserved fixture domain; replace it with a controlled test endpoint when validating decisions. A live unanswered question can create an owner-cabinet entry and trigger an email. Do not send synthetic refusal probes to someone else's live passport.

| Surface | Meaning |
|---|---|
| Built-in HTTP Request | Public facts, trust checks and evidence-grounded questions; no dedicated node is required. Inspect structured outcome and separate HTTP failures. |
| Native MCP | Connect to `https://intesta.io/mcp` over Streamable HTTP. Use `entity_domain` in native `ask` and `get_passport`; check the discovered tool schema. |
| Community package | [`n8n-nodes-intesta@0.1.1`](https://www.npmjs.com/package/n8n-nodes-intesta/v/0.1.1) is published on npm with build provenance; Submitted for official n8n verification; the automated pre-check returned Changes required. |

The 0.1.2 candidate has four operations: Search, Get Facts, Get Passport Descriptor and Ask. The built-in MCP Client workflow can retrieve the full passport separately. An A1 domain-control result or an owner-claimed fact is not independent verification of the business fact.

## Validation scope

The exact candidate `4cd09068faca3995dc5dcef7168f83be3ec31f99` passed the package scanner and four-operation smoke test in n8n 2.41.5. The credential-free isolated workflow matrix used synthetic, PostgreSQL-backed public-response fixtures for evidence outcomes and injected service-unavailable/timeout responses for the transport branches. Those results are not a production availability test or n8n verification.

- [Published 0.1.1 build](https://github.com/agentlabbusiness/n8n-nodes-intesta/actions/runs/48391170243)
- [Reviewed 0.1.0 candidate build](https://github.com/agentlabbusiness/n8n-nodes-intesta/actions/runs/48099073371)
- [Live developer guide](https://intesta.io/developers#n8n)
- [Response contract](https://intesta.io/docs)
- [Benchmark evidence and reproducibility limits](https://github.com/agentlabbusiness/intesta-public/blob/main/docs/benchmarks.md)
