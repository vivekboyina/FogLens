# FogLens
**See beyond the fog.** A winter travel planning prototype combining modelled visibility forecasts, recent community observations and route/time comparison. For AWS Winter Hacks 2026.

[Open the deployed FogLens app](https://main.dohonty113ocj.amplifyapp.com/)

## Try FogLens

- **Live API** — Choose endpoints with map pins or place search, or use the default Connaught Place → Cyber City route. Set a departure time and select **Plan Route via API** to compare +0, +60, and +120 minutes on the same route. Select a segment to see modelled visibility in metres, the separate Open-Meteo fog-code result, and any nearby report summary for the +0-minute window.
- **Simulated Demo Mode** — Select **Demo Mode** and the +0-minute window for a labelled sample route, forecast, and community observations. Select the second segment to see a 650 m forecast alongside corroborated sample reports below 100 m. Observation pins appear only in this simulated window, and the fixtures stay out of live storage.
- **Report** — The signed-in form lets stationary observers and passengers choose an estimated visibility band and consent to sharing an approximate location. Use an actual observation from your current area.

Forecasts are regional model estimates. Local fog is possible even when there is no fog code or nearby report. Use the comparisons as planning context only.

Live route planning and the fog-code display were verified in desktop and mobile browser viewports. Live signed-in report submission, nearby readback, and owner deletion were manually verified. Physical-device testing remains unverified.

## Stack
The React, TypeScript, Tailwind, and Leaflet frontend runs on AWS Amplify Hosting. AWS SAM defines the Python Lambda backend, API Gateway HTTP API, DynamoDB, and Cognito. See the [deployment guide](docs/DEPLOYMENT.md) and [submission writeup](docs/SUBMISSION.md).
