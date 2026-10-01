# NetLink documentation

One central network across Yemen's independent hotspots. One code, one balance, works anywhere.

## Start here

| If you are… | Read |
|---|---|
| New to the project | [PRD.md](./PRD.md) — the problem, the users, the decisions and why |
| Building the backend | [API.md](./API.md), then [Netlink_MikroTik_Architecture_Report.md](./Netlink_MikroTik_Architecture_Report.md) |
| Building the app | [DEVELOPMENT.md](./DEVELOPMENT.md), then [ARCHITECTURE.md](./ARCHITECTURE.md) |
| Shipping a build | [CI-CD.md](./CI-CD.md) — signing, GitHub Releases, Google Play |
| Filling in Play Console | [PLAY-LISTING.md](./PLAY-LISTING.md) — every store field and declaration, ready to paste |
| Writing or checking requirements | [SRS.md](./SRS.md) |

## The documents

| Document | Contents | Status |
|---|---|---|
| [PRD.md](./PRD.md) | Problem, users, product decisions and rationale, business model, scope, metrics, risks | Living |
| [SRS.md](./SRS.md) | Numbered functional and non-functional requirements, screen inventory, design system | Living |
| [API.md](./API.md) | The endpoint contract. Normative for the backend team | Specification |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | How the system fits together; the mobile client in detail | Living |
| [DEVELOPMENT.md](./DEVELOPMENT.md) | Running it, and fixes for failures we have actually hit | Living |
| [CI-CD.md](./CI-CD.md) | Release signing, the two GitHub Actions workflows, Play Console setup | Living |
| [PLAY-LISTING.md](./PLAY-LISTING.md) | Store listing copy (ar/en), content declarations, Data safety answers derived from the code | Living |
| [PRIVACY-POLICY.md](./PRIVACY-POLICY.md) | Draft policy to host publicly. Must stay in step with PLAY-LISTING §3.8 | Draft — needs legal review |
| [Netlink_MikroTik_Architecture_Report.md](./Netlink_MikroTik_Architecture_Report.md) | MikroTik, WireGuard, FreeRADIUS, MariaDB. **Authoritative** for the AAA layer | Reference (Arabic) |
| [../mock-server/README.md](../mock-server/README.md) | The simulated backend the app runs against today | Living |

## Four facts worth knowing before anything else

**Validity starts at first successful authentication, not at purchase.** An unused voucher loses no days. Architecture report §18.

**Three independent limits end a card:** total data, cumulative connected time, and wall-clock validity. Time limit is not validity. Architecture report §14 and §17.

**One session per card at a time.** A lock in the authentication decision engine, not a policy we can relax in the app. Architecture report §31.

**One code per customer, no password.** A purchase tops up the balance and replaces the code. The code is the whole credential, so the server appends random characters the customer cannot choose. [API.md](./API.md) §2.3–2.4.

## Contract files that must stay in step

`docs/API.md` · `src/shared/api/contract.ts` · `mock-server/`

Change one, change all three.

## Open decisions

Tracked in [PRD.md](./PRD.md) §10 and [API.md](./API.md) §14. The ones that block work: unlimited-data handling, whether vouchers are realm-scoped or nationwide, which payment providers are commercially confirmed, and walled-garden allowlisting on partner routers.
