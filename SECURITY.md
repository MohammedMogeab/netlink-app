# Reporting a vulnerability

**Do not open a public issue.** Email **security@netlinks.dev**.

This app holds prepaid access codes. A code *is* the credential — there is no
second factor — so anything that reveals one to the wrong person is serious.

See the [full policy in the server
repository](https://github.com/MohammedMogeab/NetlinkBackend/blob/main/SECURITY.md);
it covers both repositories, including response times.

## Particularly interesting here

- anything that reveals a card code to another account or another app
- anything left in storage after sign-out
- anything that sends a code or a token somewhere it should not go
- the offline code cache, and what it keeps

## Already known

- the app accepts **Yemeni numbers only** — `normalisePhone` hard-codes +967.
  Deliberate, but it means the country cannot be changed without a code change.
