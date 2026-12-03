# Environment

### The demo resets its data about every hour, around minute 00 UTC
Product ids change at each reset, so products are found by visible name. Runs avoid hh:57 to hh:05 UTC. Right after
a reset the site can be unstable: a full Playwright run started at 15:06 UTC on 2026-12-03 had 10 failures
(an HTTP 500 on a create request and 30-second timeouts across unrelated specs); a rerun at 15:10 UTC had 55 of 56
passing, the remaining failure a connection timeout to the API host.
Source: `prd/toolshop-cart-prd.md` section 7; sibling repository playwright-test-framework, local runs 2026-12-03;
seeded 2026-12-03 during repository setup; repeated.

### Cloudflare challenges page loads from GitHub-hosted runners
Page loads from a GitHub Actions runner were answered with HTTP 403 and `cf-mitigated: challenge`; API calls from the
same runner worked. Browser runs therefore happen locally, and CI runs only offline checks. Getting around bot
protection is not attempted.
Source: sibling repository playwright-test-framework, README "first CI run"; seeded 2026-12-03 during repository
setup; observed-once.
