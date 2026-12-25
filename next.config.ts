import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'export',
  reactStrictMode: true,
  // Stops `next dev` from writing AGENTS.md into the repository.
  agentRules: false,
  // With a root layout per language, the 404 page has none to sit in.
  experimental: { agentUpgrade: false, globalNotFound: true },
};

export default nextConfig;
