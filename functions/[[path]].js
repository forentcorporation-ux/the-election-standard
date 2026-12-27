// Pages and the standalone Worker share the same catalog and route validation.
// The generated Pages routing manifest limits calls to election URLs.
import worker from '../worker/index.js';

export function onRequest({request,env}) {
  const origin = new URL(request.url).origin;
  const ASSETS = {
    fetch(input) {
      const url = new URL(input.url);
      return env.ASSETS.fetch(new Request(origin + url.pathname + url.search, input));
    }
  };
  return worker.fetch(request,{ASSETS});
}
