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
  SUPABASE_PUBLISHABLE_KEY: required("SUPABASE_PUBLISHABLE_KEY"),
  SUPABASE_SECRET_KEY: required("SUPABASE_SECRET_KEY"),
  DATABASE_URL: required("DATABASE_URL"),
  APP_URL: process.env.APP_URL ?? "http://localhost:5173",
  API_URL: process.env.API_URL ?? "http://localhost:8000",
};
