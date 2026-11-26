# Data model

The sample date is 2026-11-26, in `src/domain/time.ts`. Facts live in `src/data/mock.json`. `src/domain/catalog.ts` clones that file and adds 27 fillers plus two fixtures that are not part of the Brightpath count of 30.

Eligibility is stored on each product. It is not a relationship state. A product can be Recommended and Not linked, or Not relevant and Not linked. The state machine below is only the relationship.

## Hierarchies

Each manager is top-level. None has a manager above it.

| Id | Name | Clients | Users on the manager |
| --- | --- | --- | --- |
| `mcc-brightpath` | Brightpath Media | Aurora, Lotus Tea, Pacific Bikes, and 27 fillers. 30 active edges | Ravi Admin, Meera Standard, Sam Standard, Tara Read-only |
| `mcc-owner` | Owner MCC | Pacific Bikes, `owner: true` | Kiran Admin |
| `mcc-reporting` | Reporting Tool MCC | Pacific Bikes | reports-svc Read-only |
| `mcc-agencyb` | Northwind Digital | None. A pending edge to Pacific Bikes | None |

## Named accounts

| Account | Id | Direct admin | Merchant Center | GA4 | YouTube |
| --- | --- | --- | --- | --- | --- |
| Aurora Retail | `acc-aurora` | Dev | `7781xxxx`, admin Priya, Not linked, Recommended | Active, purchase primary, 38 conversions in 30 days, In use, Verified | Not relevant |
| Lotus Tea | `acc-lotus` | Lin | `6644xxxx`, admin Sora, invitation pending since 2026-11-17, path A | Active, awaiting data | Request sent 2026-11-18, channel owner Nia |
| Pacific Bikes | `acc-pacific` | Ana | `5123xxxx`, active since 2026-11-05, not used by a Shopping campaign, Verified | Active, primary purchase, 0 conversions 19–26 Nov vs about 40 a week, migration 2026-11-12, Needs attention, Inferred | Context-dependent, not linked |

Agency owners on the opportunities table: Ravi for Aurora and Pacific, Meera for Lotus Tea.

Asha is only in `evalGrants`. She is admin on Aurora's ads account and on Merchant Center `7781xxxx`, so the path-B eval has an actor. She is not a displayed user.

## Fillers

Indexes 1–11: e-commerce, Search only, Merchant Center recommended and not linked. Together with Aurora that is the 12 in the insight.

Indexes 12–19: e-commerce, Merchant Center active, and a Shopping campaign whose merchant id matches. Those campaigns have impressions, so utilization is In use.

Indexes 20–27: local services. Merchant Center is not relevant. Index 20 is North Spa, direct admin Noor, GA4 not linked. Tara's GA4 eval uses that account.

No Shopping campaign is created without a merchant id.

## Fixtures outside the 30

- `acc-rejected`: Merchant Center invitation rejected on 2026-11-02.
- `acc-unknown`: Merchant Center evidence unknown. Inspect abstains.

## Evidence

| Level | Meaning in this sample |
| --- | --- |
| Verified | The fact was written on the product or computed from a campaign field |
| Inferred | Pacific's GA4 drop. Zero recent conversions against a prior weekly baseline, plus the migration date |
| Unknown | `acc-unknown`, and YouTube "in use" when a link exists but segment use is not visible |

The UI says the words. The letters V, I, and ? are not shown.

## Relationship state machine

Eligibility is decided before this diagram and does not appear in it.

```mermaid
stateDiagram-v2
  [*] --> NotLinked
  NotLinked --> Pending: Merchant Center admin proposes
  Pending --> Active: Ads admin accepts
  NotLinked --> Rejected: invitation was refused
  Rejected --> Rejected: cannot re-accept
  Active --> Active: utilization is a separate field
```

GA4 never enters Pending. A person who is not an Ads admin gets a handoff. YouTube can be Pending sent while the channel owner has not accepted.

Utilization, only after Active: Not activated, Activated, In use, Not observable, or Not applicable. Pacific Merchant Center is Active and Not activated because no enabled campaign has that merchant id. Aurora GA4 is In use because 38 conversions were recorded on a primary action.

## Effective access

`computeEffectiveAccess` walks direct users, then active manager edges, and copies each manager user's role. Pending edges are listed separately and do not grant users. Replacing Brightpath drops Ravi, Meera, Sam, and Tara. Ana, Kiran, and reports-svc remain.

Limits on the catalog: 3 direct managers, 1 manager above a manager, depth 5, 20 pending manager invitations per manager. The last limit is not a product-link limit.
