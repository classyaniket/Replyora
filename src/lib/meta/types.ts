export type MetaTokenResponse = {
  access_token: string;
  token_type?: string;
  expires_in?: number; // seconds
  user_id?: number | string;
  permissions?: string[];
};

export type MetaLongLivedTokenResponse = {
  access_token: string;
  token_type?: string;
  expires_in?: number; // seconds (typically ~60 days for long-lived)
};

export type MetaMeResponse = {
  id: string;
  user_id?: string;
  username?: string;
  name?: string;
  account_type?: string;
  profile_picture_url?: string;
  followers_count?: number;
  follows_count?: number;
  media_count?: number;
};

export type MetaApiError = {
  message: string;
  type?: string;
  code?: number;
  error_subcode?: number;
  fbtrace_id?: string;
};

export type MetaApiErrorResponse = {
  error: MetaApiError;
};

export type WebhookEntry = {
  id?: string;
  time?: number;
  changes?: Array<{
    field?: string;
    value?: Record<string, unknown>;
  }>;
  messaging?: Array<Record<string, unknown>>;
};

export type WebhookPayload = {
  object?: string;
  entry?: WebhookEntry[];
};
