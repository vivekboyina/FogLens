# MVP requirements
- Public planner: origin/destination pins or presets, departure timestamp, 3 windows (0/60/120 minutes), route polyline and sampled forecast segments, compare predicted low-visibility exposure and coverage.
- Public observations map: recent coarse location, category, age, corroboration status; no reporter identity.
- Signed-in reporter: confirm stationary/passenger, consent to approximate location, choose estimated visibility band, submit once per cell per 10 minutes. No photos or background location tracking. Revoke/delete own report.
- Engine: forecast and observations remain separate; highlight disagreements, confidence based on distinct users and freshness, expire old observations. No fabricated values, no safe/unsafe claims.
- Explicit network, loading, no data and partial coverage states; separate simulated demo mode (no demo data in live storage).
- Optional only after deployed MVP: geocoding search, saved routes and proactive alerts. No AI image detection or native app.

Acceptance: real routing/weather request, deterministic engine tests, authenticated report writes and public anonymous reads, actual AWS data path demonstrated, responsive UI, and honest demo labels. Real-world observations may be sparse; forecast-only mode must remain useful.
