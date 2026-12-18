export interface AuthSession {
  email: string
  accessToken: string
  expiresAt: number // epoch ms
  isLocalDev: boolean
}

const SESSION_KEY = 'foglens_auth_session'
const REGION = import.meta.env.VITE_COGNITO_REGION || ''
const CLIENT_ID = import.meta.env.VITE_COGNITO_CLIENT_ID || ''

export function isCognitoConfigured(): boolean {
  return Boolean(REGION && CLIENT_ID)
}

export function loadSession(): AuthSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AuthSession
    if (!parsed.expiresAt || Date.now() >= parsed.expiresAt) {
      sessionStorage.removeItem(SESSION_KEY)
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function saveSession(session: AuthSession): void {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function clearSession(): void {
  sessionStorage.removeItem(SESSION_KEY)
}

async function cognitoRequest(target: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const endpoint = `https://cognito-idp.${REGION}.amazonaws.com/`
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-amz-json-1.1',
      'X-Amz-Target': `AWSCognitoIdentityProviderService.${target}`,
    },
    body: JSON.stringify(body),
  })
  const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>
  if (!resp.ok) {
    const msg = (data.message as string) || (data.__type as string) || 'Cognito request failed'
    throw new Error(msg)
  }
  return data
}

export async function signInWithCognito(email: string, password: string): Promise<AuthSession> {
  if (!isCognitoConfigured()) {
    throw new Error('Cognito is not configured')
  }
  const data = await cognitoRequest('InitiateAuth', {
    AuthFlow: 'USER_PASSWORD_AUTH',
    ClientId: CLIENT_ID,
    AuthParameters: { USERNAME: email, PASSWORD: password },
  })
  const result = data.AuthenticationResult as { AccessToken?: string; ExpiresIn?: number } | undefined
  if (!result?.AccessToken) {
    throw new Error('Missing AccessToken from Cognito')
  }
  const session: AuthSession = {
    email,
    accessToken: result.AccessToken,
    expiresAt: Date.now() + (result.ExpiresIn ?? 3600) * 1000,
    isLocalDev: false,
  }
  saveSession(session)
  return session
}

export async function signUpWithCognito(email: string, password: string): Promise<void> {
  if (!isCognitoConfigured()) {
    throw new Error('Cognito is not configured')
  }
  await cognitoRequest('SignUp', {
    ClientId: CLIENT_ID,
    Username: email,
    Password: password,
    UserAttributes: [{ Name: 'email', Value: email }],
  })
}

export async function confirmSignUpWithCognito(email: string, code: string): Promise<void> {
  if (!isCognitoConfigured()) throw new Error('Cognito is not configured')
  await cognitoRequest('ConfirmSignUp', {
    ClientId: CLIENT_ID,
    Username: email.trim(),
    ConfirmationCode: code.trim(),
  })
}

export async function resendConfirmationCode(email: string): Promise<void> {
  if (!isCognitoConfigured()) throw new Error('Cognito is not configured')
  await cognitoRequest('ResendConfirmationCode', {
    ClientId: CLIENT_ID,
    Username: email.trim(),
  })
}

export function signInLocalDev(email: string): AuthSession {
  if (!import.meta.env.DEV) {
    throw new Error('Local mock auth is only allowed in development mode')
  }
  const session: AuthSession = {
    email,
    accessToken: 'local-dev-token',
    expiresAt: Date.now() + 3600 * 1000,
    isLocalDev: true,
  }
  saveSession(session)
  return session
}

