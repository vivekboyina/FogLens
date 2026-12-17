# FogLens AWS Deployment & Cost Guide

## Architecture Summary
- **Backend**: AWS SAM (`backend/template.yaml`) deploying API Gateway HTTP API, 5 Python 3.11 Lambda functions, DynamoDB (`ReportsTable`, `PAY_PER_REQUEST`, 24h TTL on `expiresAt`), and Cognito JWT Authorizer.
- **Frontend**: AWS Amplify Hosting (`amplify.yml`) serving the static Vite build from `frontend/dist`.
- **Production Safety**: `APP_ENV` is not `local` in AWS, so `DynamoDBReportsRepository` is enforced (fail-closed if `REPORTS_TABLE_NAME` is missing). Local mock auth (`signInLocalDev`) is gated by `import.meta.env.DEV` and is stripped from production builds.

## Estimated AWS Costs (Hackathon / Low-Traffic MVP)
- **AWS Lambda**: Free Tier (1M requests/month, 400,000 GB-s); ~$0.00.
- **API Gateway HTTP API**: $1.00 / million requests; <$0.05/month for demo traffic.
- **DynamoDB (On-Demand)**: Free Tier (25 GB storage, 25 WCU/RCU equivalent); ~$0.00–$0.25/month.
- **Amazon Cognito**: Free Tier (50,000 MAU); $0.00.
- **AWS Amplify Hosting**: Free Tier (1,000 build minutes, 15 GB served/month); $0.00.
- **Recommended**: Set an AWS Budgets alert (e.g., $5/month) before deploying.

## Exact Deployment Commands (Do Not Run Without Approval)

### 1. Backend (AWS SAM)
```powershell
cd backend
sam validate --lint
sam build
sam deploy --guided --parameter-overrides CognitoUserPoolId=<USER_POOL_ID> CognitoClientId=<CLIENT_ID>
```

### 2. Frontend (AWS Amplify)
1. Connect the repository in AWS Amplify Hosting (uses `amplify.yml` with `appRoot: frontend`).
2. Set environment variables in Amplify Console:
   - `VITE_API_BASE_URL` = `<SAM ApiUrl output>`
   - `VITE_COGNITO_REGION` = `<aws-region>`
   - `VITE_COGNITO_USER_POOL_ID` = `<USER_POOL_ID>`
   - `VITE_COGNITO_CLIENT_ID` = `<CLIENT_ID>`

### 3. Cleanup
```powershell
cd backend
sam delete
```

