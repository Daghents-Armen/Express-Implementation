const http = require('http');
const { URL } = require('url');

function createApp() {
  const middlewares = [];

  const app = {};

  app.use = (fn) => {
    middlewares.push({ type: 'middleware', fn });
  };

  ['get', 'post', 'put', 'delete'].forEach((method) => {
    app[method] = (path, ...handlers) => {
      middlewares.push({ type: 'route', method, path, handlers });
    };
  });

  app.listen = (port, cb) => {
    const server = http.createServer(async (req, res) => {
     
      const url = new URL(req.url, `http://${req.headers.host}`);
      req.path = url.pathname;
      req.query = Object.fromEntries(url.searchParams.entries());
      req.params = {}; 

      
      res.status = (code) => { res.statusCode = code; return res; };
      res.set = (name, value) => { res.setHeader(name, value); return res; };
      res.send = (body) => {
        if (typeof body === 'object') return res.json(body);
        if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'text/plain');
        res.end(body);
      };
      res.json = (obj) => {
        if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(obj));
      };

    
      let idx = 0;
      let errMode = false;
      const next = (err) => {
        if (res.writableEnded) return;
        const middleware = middlewares[idx++];
        if (!middleware) {
          
          if (errMode) return res.status(500).json({ error: 'Internal Server Error'});
          return res.status(404).json({ error: 'Not Found' });
        }

        try {
          
          if (err) {
            if (middleware.fn.length === 4) {
              errMode = true;
              return middleware.fn(err, req, res, next);
            }
          } else {
            if (middleware.type === 'middleware' && middleware.fn.length < 4) {
              return middleware.fn(req, res, next);
            } else if (middleware.type === 'route' && middleware.fn.length < 4) {
              if (middleware.method.toUpperCase() === req.method) {
                const paramsMatch = matchRoute(middleware.path, req.path);
                if (paramsMatch) {
                  req.params = paramsMatch;
                 
                  let hIdx = 0;
                  const runHandler = () => {
                    const handler = middleware.handlers[hIdx++];
                    if (!handler) return next();
                    handler(req, res, runHandler);
                  };
                  return runHandler();
                }
              }
            }
          }
          next(err);
        } catch (error) {
          next(error);
        }
      };

      next();
    });

    server.listen(port, cb);
  };

  return app;
}


function matchRoute(routePath, requestPath) {
  const routeParts = routePath.split('/').filter(Boolean);
  const reqParts = requestPath.split('/').filter(Boolean);

  if (routeParts.length !== reqParts.length) return null;

  const params = {};

  for (let i = 0; i < routeParts.length; i++) {
    if (routeParts[i].startsWith(':')) {
      params[routeParts[i].slice(1)] = reqParts[i];
    } else if (routeParts[i] !== reqParts[i]) {
      return null;
    }
  }

  return params;
}

module.exports = createApp;
