function required(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  console.log("env:", { [key]: value });
  return value;
}

export const env = {
  SUPABASE_URL: required("SUPABASE_URL"),
  SUPABASE_ANON_KEY: required("SUPABASE_ANON_KEY"),
  SUPABASE_SERVICE_ROLE_KEY:
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    process.env.SUPABASE_ANON_KEY ??
    "",
  DATABASE_URL: required("DATABASE_URL"),
  APP_URL: process.env.APP_URL ?? "http://localhost:5173",
  API_URL: process.env.API_URL ?? "http://localhost:8000",
  // VITE_CLARITY_ID: required("VITE_CLARITY_ID"),
};
