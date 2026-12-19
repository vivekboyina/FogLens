# FogLens · AWS Winter Hacks 2026

## Problem and solution

Winter commuters can check a regional forecast, but visibility can vary along a journey. FogLens compares three departure times on the same road route and estimates low-visibility exposure and forecast coverage at sampled points. The planner displays modelled visibility in metres alongside a separate Open-Meteo fog-code result. Recent nearby community observations can flag a disagreement in the +0-minute window. Stationary observers and passengers can sign in to share a visibility band and an approximate location with consent.

[Live app](https://main.dohonty113ocj.amplifyapp.com/) · [Public repository](https://github.com/vivekboyina/FogLens)

## Built on AWS

Amplify Hosting serves the frontend. API Gateway HTTP API and Python Lambda handle public route planning and nearby report reads. Cognito authenticates report submissions and deletions. DynamoDB stores reports with a 24-hour expiry, and AWS SAM defines the backend infrastructure.

## Verification and limitations

Live planning for Connaught Place → Cyber City and the separate fog-code display were verified in desktop and mobile browser viewports. Live signed-in report submission, nearby readback, and owner deletion were manually verified. Physical-device testing remains unverified. Forecasts are regional model estimates, coverage and community observations can be sparse, and public provider availability can affect results. FogLens is an advisory planning prototype. The labelled simulation shows a reproducible disagreement, and observation pins appear only in its +0-minute window.

## AI tools and data credits

OpenAI Codex assisted with implementation, deployment troubleshooting, live UI verification, and submission documentation.

- Visibility and weather codes from [Open-Meteo](https://open-meteo.com/en/terms).
- Road routes from the [OSRM public demo service](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server).
- Map tiles and place data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Place search uses [Nominatim](https://nominatim.org/).
