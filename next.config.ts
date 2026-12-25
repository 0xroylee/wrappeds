import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'export',
  reactStrictMode: true,
  // Stops `next dev` from writing AGENTS.md into the repository.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
