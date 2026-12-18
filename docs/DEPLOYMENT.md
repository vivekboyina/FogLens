# FogLens AWS Deployment Guide

## Architecture Summary
- **Backend**: AWS SAM (`backend/template.yaml`) deploying API Gateway HTTP API, 5 Python 3.11 Lambda functions, DynamoDB (`ReportsTable`, `PAY_PER_REQUEST`, 24h TTL on `expiresAt`), and a Cognito User Pool (`FogLensUserPool`) + public app client (`FogLensUserPoolClient`) wired to the HTTP API JWT authorizer.
- **Frontend**: AWS Amplify Hosting (`amplify.yml`) serving the static Vite build from `frontend/dist`.
- **Production Safety**: `APP_ENV` is not `local` in AWS, so `DynamoDBReportsRepository` is enforced (fail-closed if `REPORTS_TABLE_NAME` is missing). Local mock auth (`signInLocalDev`) is gated by `import.meta.env.DEV` and is stripped from production builds.

## Cost Controls
- DynamoDB uses `PAY_PER_REQUEST` with 24h TTL on reports.
- API Gateway HTTP API has default throttling (`ThrottlingBurstLimit: 20`, `ThrottlingRateLimit: 10`).
- Set an AWS Budgets alert in your account before deploying.

## Exact Deployment Commands (Do Not Run Without Approval)

### 1. Backend (AWS SAM)
```powershell
cd backend
sam validate --lint
sam build
sam deploy --guided
```
Note the stack outputs: `ApiUrl`, `CognitoUserPoolId`, and `CognitoClientId`.

### 2. Frontend (AWS Amplify)
1. Connect the repository in AWS Amplify Hosting (uses `amplify.yml` with `appRoot: frontend`).
2. Set environment variables in Amplify Console using the SAM stack outputs:
   - `VITE_API_BASE_URL` = `<ApiUrl>`
   - `VITE_COGNITO_REGION` = `<aws-region>`
   - `VITE_COGNITO_USER_POOL_ID` = `<CognitoUserPoolId>`
   - `VITE_COGNITO_CLIENT_ID` = `<CognitoClientId>`

### 3. Cleanup
```powershell
cd backend
sam delete
```
