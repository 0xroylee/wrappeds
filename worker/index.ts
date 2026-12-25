import { COUNT_PATH } from '../src/core/count';
import { handleCount } from './count';

export default {
  fetch(request, env) {
    if (new URL(request.url).pathname === COUNT_PATH) return handleCount(request, env.EXPORTS);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
