# Uploaded Lovable Zone 9.9.9 audit

Scope: all six JavaScript files, manifest, popup HTML and images. Scripts are obfuscated single-line bundles; analysis used static decoding of string tables and bounded isolated decoder evaluation, never executing the original extension with user credentials.

| File | Original purpose | Treatment in 5.70 |
| --- | --- | --- |
| background.js | License/device handling; HTTP provider dispatcher; cookie/session switching; pairing, chat, lab, remix and asset proxy | Replaced by a minimal Store worker; no cookie access or generic fetch proxy |
| content.js | Page-to-worker bridge; license/token mirroring; preview-media discovery; UI/diagnostic rewriting | Not loaded; user-triggered insertion targets only the active Lovable tab |
| inject.js | Floating panel; captured Bearer/Castle tokens; project invitations; intercepted chat; paired and legacy account switching; remix and transcript filtering | Not loaded; popup handles licensing; provider operations remain disconnected |
| popup.js | License activation and Primary/Secondary provider selection | Replaced with FoxGEN activation, fresh credit reads and local draft tools |
| prompt_file.js | Automatically converts prompt to file, uploads through page UI, replaces text and resubmits | Replaced by explicit open/save/insert draft operations; no automatic send |
| prompt_bridge.js | Patches fetch/postMessage payloads to a short file instruction while a pending prompt exists | Not loaded; no request rewriting |
| manifest.json | Cookies/storage/tabs; HTTP provider permission; document-start main-world scripts | HTTPS Store hosts only; storage + activeTab + scripting; no always-running page script |
| popup.html / icons | Original operator's branding and community links | Independent FoxGEN/owner-logo assets and Store community links |

## Material risks found
- Original provider: http://16.171.141.198:3000. Chat/pairing requests include user authentication tokens, original prompts, project/message IDs and complete request bodies over unencrypted HTTP.
- Legacy switching installs provider-returned cookies, storage and authentication state; visible switching also supports virtual-pair account allocation. Licensing alone cannot authorize either operation.
- Original script copies project secrets into page storage, retrieves invitation magic codes, and exposes licensing/authentication data to the page. That creates exposure; a separate secrets-upload endpoint was not established.
- Original script hides/rewrites author identities, message content and TypeScript diagnostics; some failed operations return synthetic HTTP 202. Displayed success is not evidence of generation.
- Cached client credit checks, zeroed cooldowns, prompt-file wrapping and diagnostic-themed routes do not demonstrate any working upstream billing bypass. Native Lovable/provider authorization remains independent.
- Automatic prompt rewriting does not reliably verify attachment completion; original auto-remix references an absent relay implementation.

## Release boundaries
The owner explicitly declined the old provider. This release offers verified Store licensing/credit display and safe local draft helpers, not the original third-party generation/account services. Future provider work requires an owned/authorized documented integration, no browser-session relay, server-owned usage accounting and explicit successful operation results. Existing Store credit debit endpoints and all other edition files are unchanged.