# FogLens
**See beyond the fog.** A winter travel planning prototype combining modelled visibility forecasts, recent community observations and route/time comparison. For AWS Winter Hacks 2026.

## MVP demo
1. Pick origin/destination (map pins or preset locations) and earliest departure.
2. Compare three departure windows on the same road route, using weather samples at estimated passage times.
3. Inspect a segment with a recent community report that disagrees with the forecast. See source, age, and confidence separately.
4. Submit a report as a passenger or stationary observer; refresh the analysis.

Forecasts are regional model estimates, not measured road visibility. No report does not mean clear roads. Results are advisory, not safe-driving guidance. Demo fixtures are clearly labelled and isolated from live data.

## Stack
React + TypeScript + Tailwind + Leaflet; Python + AWS Lambda + API Gateway + DynamoDB + Cognito; AWS SAM and Amplify Hosting; Open-Meteo and OSRM public demo services (limited, noncommercial prototype use). See docs for contracts. AWS deployment and real device validation remain pending.
