# No live Google calls

Relink v3.1 does not ship a Google Ads client. `npm run demo` and `npm run mcp` read `src/data/mock.json` and the rules in `src/domain`. Nothing in this build calls Google, Merchant Center, GA4, or YouTube.

The API names in the product spec (`ProductLinkService`, `ProductLinkInvitationService`, Merchant API `accounts.services.propose`, `CustomerManagerLinkService.MoveManagerLink`) are labels on simulated steps. A handoff record is local. Its text says no Merchant Center request exists yet.

See [spec-v3.1.md](spec-v3.1.md) appendix B for which real-world capabilities are mocked.
