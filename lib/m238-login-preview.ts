// Synthetic demo only, disabled on production and on unknown hosting contexts.
export function isLoginDesignPreview() {
  if (process.env.VERCEL_ENV === "production" || process.env.CONTEXT === "production") return false;
  return process.env.VERCEL_ENV === "preview" ||
    process.env.CONTEXT === "deploy-preview" ||
    process.env.NODE_ENV === "development";
}
