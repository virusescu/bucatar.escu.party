export default {
  async fetch(request, env) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return env.ASSETS.fetch(request);
    }

    const url = new URL(request.url);
    const match = url.pathname.match(/^\/recipe\/([^/]+)\/?$/);

    if (!match) {
      return env.ASSETS.fetch(request);
    }

    let slug;
    try {
      slug = decodeURIComponent(match[1]);
    } catch {
      return env.ASSETS.fetch(request);
    }

    const [indexRes, recipeRes] = await Promise.all([
      env.ASSETS.fetch(new Request(new URL('/index.html', url.origin))),
      env.ASSETS.fetch(new Request(new URL(`/recipes/${encodeURIComponent(slug)}.json`, url.origin))),
    ]);

    if (!indexRes.ok) {
      return indexRes;
    }

    if (!recipeRes.ok) {
      return new Response(indexRes.body, {
        status: 404,
        headers: {
          'content-type': 'text/html; charset=utf-8',
        },
      });
    }

    let recipe;
    try {
      recipe = await recipeRes.json();
    } catch {
      return indexRes;
    }

    const recipeTitle = recipe.title || 'bucatar.escu.party';
    const pageTitle = `${recipeTitle} - bucatar.escu.party`;
    const description =
      recipe.subtitle || 'Personal collection of favorite kitchen recipes.';
    const canonicalUrl = new URL(
      `/recipe/${encodeURIComponent(recipe.slug || slug)}`,
      url.origin
    ).href;
    const imageUrl = recipe.image
      ? new URL(`/${String(recipe.image).replace(/^\/+/, '')}`, url.origin).href
      : null;

    const rewritten = new HTMLRewriter()
      .on('title', {
        element(el) {
          el.setInnerContent(pageTitle);
        },
      })
      .on('meta[name="description"]', {
        element(el) {
          el.setAttribute('content', description);
        },
      })
      .on('link[rel="canonical"]', {
        element(el) {
          el.setAttribute('href', canonicalUrl);
        },
      })
      .on('meta[property="og:title"]', {
        element(el) {
          el.setAttribute('content', recipeTitle);
        },
      })
      .on('meta[property="og:description"]', {
        element(el) {
          el.setAttribute('content', description);
        },
      })
      .on('meta[property="og:url"]', {
        element(el) {
          el.setAttribute('content', canonicalUrl);
        },
      })
      .on('meta[property="og:type"]', {
        element(el) {
          el.setAttribute('content', 'article');
        },
      })
      .on('meta[property="og:image"]', {
        element(el) {
          if (imageUrl) el.setAttribute('content', imageUrl);
          else el.remove();
        },
      })
      .on('meta[name="twitter:card"]', {
        element(el) {
          el.setAttribute('content', imageUrl ? 'summary_large_image' : 'summary');
        },
      })
      .on('meta[name="twitter:title"]', {
        element(el) {
          el.setAttribute('content', recipeTitle);
        },
      })
      .on('meta[name="twitter:description"]', {
        element(el) {
          el.setAttribute('content', description);
        },
      })
      .on('meta[name="twitter:image"]', {
        element(el) {
          if (imageUrl) el.setAttribute('content', imageUrl);
          else el.remove();
        },
      })
      .transform(indexRes);

    const headers = new Headers(rewritten.headers);
    headers.set('content-type', 'text/html; charset=utf-8');
    headers.set('cache-control', 'public, max-age=300');

    return new Response(rewritten.body, {
      status: 200,
      headers,
    });
  },
};
