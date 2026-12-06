import {handleGicApi, jsonResponse} from '../backend/gic-api.mjs';
import {handleUploadApi} from '../backend/upload-api.mjs';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/gic') {
      return await handleGicApi(request, env);
    }
    if (url.pathname === '/api/upload') {
      return await handleUploadApi(request, env);
    }
    if (url.pathname.startsWith('/api/')) {
      return jsonResponse({error: 'Not found'}, 404);
    }
    if (env.ASSETS) {
      return await env.ASSETS.fetch(request);
    }
    return new Response('Not found', {status: 404});
  }
};
